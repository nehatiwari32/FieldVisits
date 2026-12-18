import {
  BASE_RETRY_DELAY_MS,
  MAX_AUTO_RETRIES,
  MAX_RETRY_DELAY_MS,
  computeRetryDelayMs,
  isVisitEligibleForSync,
  syncPendingVisits,
} from '../src/services/syncEngine';
import {
  StorageAdapter,
  createAndSaveVisit,
  loadVisits,
  saveVisits,
} from '../src/services/visitStorage';
import {Visit} from '../src/types/visit';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: async key => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
  };
}

describe('syncEngine', () => {
  test('returns zero counts when queue is empty or all visits are synced/syncing', async () => {
    const storage = createMemoryStorage();
    const emptySummary = await syncPendingVisits({
      storage,
      uploader: async () => ({
        serverId: 'srv_x',
        syncedAt: '2026-12-18T10:00:00.000Z',
      }),
    });
    expect(emptySummary).toEqual({
      attempted: 0,
      succeeded: 0,
      failed: 0,
      visits: [],
    });

    const base: Visit = {
      id: 'v1',
      shopName: 'Alpha Store',
      outcome: 'sale_made',
      note: '',
      createdAt: '2026-12-18T09:00:00.000Z',
      visitDate: '2026-12-18',
      syncStatus: 'synced',
      syncAttempts: 0,
    };
    await saveVisits([base], storage);

    const noopSummary = await syncPendingVisits({
      storage,
      uploader: jest.fn(),
    });
    expect(noopSummary.attempted).toBe(0);
    expect(
      isVisitEligibleForSync({...base, syncStatus: 'syncing'}, Date.now()),
    ).toBe(false);
  });

  test('transitions pending -> syncing -> synced and notifies onVisitsUpdated', async () => {
    const storage = createMemoryStorage();
    await createAndSaveVisit(
      {shopName: 'Corner Mart', outcome: 'sale_made', note: 'Bought 2 cases'},
      storage,
    );

    const observedStatuses: string[] = [];
    const summary = await syncPendingVisits({
      storage,
      onVisitsUpdated: updated => {
        observedStatuses.push(updated[0].syncStatus);
      },
      uploader: async visit => ({
        serverId: `srv_${visit.id}`,
        syncedAt: '2026-12-18T10:00:00.000Z',
      }),
    });

    expect(observedStatuses).toEqual(['syncing', 'synced']);
    expect(summary.attempted).toBe(1);
    expect(summary.succeeded).toBe(1);
    expect(summary.failed).toBe(0);

    const persisted = await loadVisits(storage);
    expect(persisted[0].syncStatus).toBe('synced');
    expect(persisted[0].syncedAt).toBe('2026-12-18T10:00:00.000Z');
  });

  test('records failure, increments attempts, handles non-Error throws, and retries after backoff', async () => {
    const storage = createMemoryStorage();
    let clockMs = 1_700_000_000_000;

    await createAndSaveVisit(
      {shopName: 'Sunrise Grocer', outcome: 'restock_needed', note: ''},
      storage,
    );

    // Attempt 1 fails with Error
    const fail1 = await syncPendingVisits({
      storage,
      nowMs: () => clockMs,
      uploader: async () => {
        throw new Error('503 Service Unavailable');
      },
    });
    expect(fail1.failed).toBe(1);

    let stored = await loadVisits(storage);
    expect(stored[0].syncStatus).toBe('failed');
    expect(stored[0].syncAttempts).toBe(1);
    expect(stored[0].lastSyncError).toBe('503 Service Unavailable');
    expect(new Date(stored[0].nextRetryAt!).getTime()).toBe(
      clockMs + BASE_RETRY_DELAY_MS,
    );

    // Before backoff expires: skipped
    clockMs += 1000;
    const skipped = await syncPendingVisits({
      storage,
      nowMs: () => clockMs,
      uploader: async () => ({
        serverId: 'srv_1',
        syncedAt: '2026-12-18T10:01:00.000Z',
      }),
    });
    expect(skipped.attempted).toBe(0);

    // Attempt 2 fails with non-Error rejection -> falls back to 'Unknown sync error' and doubles backoff to 4000ms
    clockMs += BASE_RETRY_DELAY_MS;
    const fail2 = await syncPendingVisits({
      storage,
      nowMs: () => clockMs,
      uploader: () => Promise.reject({code: 504}),
    });
    expect(fail2.failed).toBe(1);
    stored = await loadVisits(storage);
    expect(stored[0].syncAttempts).toBe(2);
    expect(stored[0].lastSyncError).toBe('Unknown sync error');
    expect(new Date(stored[0].nextRetryAt!).getTime()).toBe(clockMs + 4000);

    // Wait 4000ms -> succeeds and clears error/nextRetryAt
    clockMs += 4000;
    const success = await syncPendingVisits({
      storage,
      nowMs: () => clockMs,
      uploader: async visit => ({
        serverId: `srv_${visit.id}`,
        syncedAt: '2026-12-18T10:02:00.000Z',
      }),
    });

    expect(success.succeeded).toBe(1);
    stored = await loadVisits(storage);
    expect(stored[0].syncStatus).toBe('synced');
    expect(stored[0].lastSyncError).toBeUndefined();
    expect(stored[0].nextRetryAt).toBeUndefined();
  });

  test('computes capped exponential backoff delays', () => {
    expect(computeRetryDelayMs(0)).toBe(2000);
    expect(computeRetryDelayMs(1)).toBe(2000);
    expect(computeRetryDelayMs(2)).toBe(4000);
    expect(computeRetryDelayMs(3)).toBe(8000);
    expect(computeRetryDelayMs(4)).toBe(16000);
    expect(computeRetryDelayMs(5)).toBe(MAX_RETRY_DELAY_MS);
    expect(computeRetryDelayMs(10)).toBe(MAX_RETRY_DELAY_MS);
  });

  test('handles partial batch failure where one visit fails and another succeeds', async () => {
    const storage = createMemoryStorage();
    await saveVisits(
      [
        {
          id: 'v_ok',
          shopName: 'Good Signal Shop',
          outcome: 'sale_made',
          note: '',
          createdAt: '2026-12-18T09:00:00.000Z',
          visitDate: '2026-12-18',
          syncStatus: 'pending',
          syncAttempts: 0,
        },
        {
          id: 'v_bad',
          shopName: 'Dead Zone Shop',
          outcome: 'follow_up',
          note: '',
          createdAt: '2026-12-18T09:05:00.000Z',
          visitDate: '2026-12-18',
          syncStatus: 'pending',
          syncAttempts: 0,
        },
      ],
      storage,
    );

    const summary = await syncPendingVisits({
      storage,
      uploader: async visit => {
        if (visit.id === 'v_bad') {
          throw new Error('Gateway timeout');
        }
        return {
          serverId: `srv_${visit.id}`,
          syncedAt: '2026-12-18T09:06:00.000Z',
        };
      },
    });

    expect(summary.attempted).toBe(2);
    expect(summary.succeeded).toBe(1);
    expect(summary.failed).toBe(1);

    const stored = await loadVisits(storage);
    expect(stored.find(v => v.id === 'v_ok')?.syncStatus).toBe('synced');
    expect(stored.find(v => v.id === 'v_bad')?.syncStatus).toBe('failed');
    expect(stored.find(v => v.id === 'v_bad')?.lastSyncError).toBe(
      'Gateway timeout',
    );
  });

  test('stops auto-retrying after MAX_AUTO_RETRIES unless forceRetry is true', async () => {
    const storage = createMemoryStorage();
    const visit: Visit = {
      id: 'v_exhausted',
      shopName: 'Metro Corner',
      outcome: 'follow_up',
      note: 'Check tomorrow',
      createdAt: '2026-12-18T09:00:00.000Z',
      visitDate: '2026-12-18',
      syncStatus: 'failed',
      syncAttempts: MAX_AUTO_RETRIES,
      lastSyncError: 'Network timeout',
      nextRetryAt: '2026-12-18T09:01:00.000Z',
    };
    await saveVisits([visit], storage);

    expect(
      isVisitEligibleForSync(visit, Date.parse('2026-12-18T12:00:00.000Z'), false),
    ).toBe(false);
    expect(
      isVisitEligibleForSync(visit, Date.parse('2026-12-18T12:00:00.000Z'), true),
    ).toBe(true);

    const autoSummary = await syncPendingVisits({
      storage,
      nowMs: () => Date.parse('2026-12-18T12:00:00.000Z'),
      uploader: async () => ({
        serverId: 'srv_v_exhausted',
        syncedAt: '2026-12-18T12:00:00.000Z',
      }),
    });
    expect(autoSummary.attempted).toBe(0);

    const forcedSummary = await syncPendingVisits({
      storage,
      forceRetry: true,
      uploader: async () => ({
        serverId: 'srv_v_exhausted',
        syncedAt: '2026-12-18T12:00:05.000Z',
      }),
    });
    expect(forcedSummary.attempted).toBe(1);
    expect(forcedSummary.succeeded).toBe(1);
  });

  test('retries only the targeted visit when targetVisitId is provided', async () => {
    const storage = createMemoryStorage();
    const baseVisit = {
      outcome: 'sale_made' as const,
      note: '',
      createdAt: '2026-12-18T09:00:00.000Z',
      visitDate: '2026-12-18',
      syncStatus: 'failed' as const,
      syncAttempts: 1,
    };

    await saveVisits(
      [
        {...baseVisit, id: 'v1', shopName: 'Shop One'},
        {...baseVisit, id: 'v2', shopName: 'Shop Two'},
      ],
      storage,
    );

    const summary = await syncPendingVisits({
      storage,
      forceRetry: true,
      targetVisitId: 'v2',
      uploader: async visit => ({
        serverId: `srv_${visit.id}`,
        syncedAt: '2026-12-18T10:00:00.000Z',
      }),
    });

    expect(summary.attempted).toBe(1);
    const stored = await loadVisits(storage);
    expect(stored.find(v => v.id === 'v1')?.syncStatus).toBe('failed');
    expect(stored.find(v => v.id === 'v2')?.syncStatus).toBe('synced');
  });
});
