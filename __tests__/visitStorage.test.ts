import {
  NETWORK_MODE_STORAGE_KEY,
  StorageAdapter,
  VISITS_STORAGE_KEY,
  createAndSaveVisit,
  filterTodaysVisits,
  getLocalDateKey,
  loadNetworkMode,
  loadVisits,
  saveNetworkMode,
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

describe('visitStorage', () => {
  test('returns empty array when storage is empty or corrupted', async () => {
    const storage = createMemoryStorage();
    expect(await loadVisits(storage)).toEqual([]);

    await storage.setItem(VISITS_STORAGE_KEY, '{invalid-json');
    expect(await loadVisits(storage)).toEqual([]);

    await storage.setItem(VISITS_STORAGE_KEY, JSON.stringify({notAnArray: true}));
    expect(await loadVisits(storage)).toEqual([]);
  });

  test('creates, trims, and persists visits across restarts and resets stranded syncing items', async () => {
    const storage = createMemoryStorage();
    const fixedDate = new Date(2026, 11, 18, 9, 30, 0);

    const {visit} = await createAndSaveVisit(
      {
        shopName: '  Lakshmi Bakery  ',
        outcome: 'sale_made',
        note: '  Delivered 10 packs  ',
        photoUri: 'file:///tmp/shop.jpg',
      },
      storage,
      fixedDate,
    );

    expect(visit.shopName).toBe('Lakshmi Bakery');
    expect(visit.note).toBe('Delivered 10 packs');
    expect(visit.photoUri).toBe('file:///tmp/shop.jpg');
    expect(visit.syncStatus).toBe('pending');
    expect(visit.syncAttempts).toBe(0);
    expect(visit.visitDate).toBe(getLocalDateKey(fixedDate));

    // Simulate app being killed mid-sync with one syncing, one synced, one failed
    const mixedVisits: Visit[] = [
      {...visit, syncStatus: 'syncing'},
      {
        ...visit,
        id: 'v_synced',
        shopName: 'Synced Store',
        syncStatus: 'synced',
      },
      {
        ...visit,
        id: 'v_failed',
        shopName: 'Failed Store',
        syncStatus: 'failed',
        syncAttempts: 2,
      },
    ];
    await saveVisits(mixedVisits, storage);

    const reloaded = await loadVisits(storage);
    expect(reloaded).toHaveLength(3);
    expect(reloaded[0].syncStatus).toBe('pending');
    expect(reloaded[1].syncStatus).toBe('synced');
    expect(reloaded[2].syncStatus).toBe('failed');
  });

  test('filters todays visits sorted newest-first and excludes older or future days', () => {
    const today = new Date(2026, 11, 18, 14, 0, 0);
    const todayKey = getLocalDateKey(today);

    const visits: Visit[] = [
      {
        id: 'old',
        shopName: 'Yesterday Mart',
        outcome: 'closed',
        note: '',
        createdAt: '2026-12-17T16:00:00.000Z',
        visitDate: '2026-12-17',
        syncStatus: 'synced',
        syncAttempts: 0,
      },
      {
        id: 'early',
        shopName: 'Morning Tea Stall',
        outcome: 'sale_made',
        note: '',
        createdAt: '2026-12-18T08:30:00.000Z',
        visitDate: todayKey,
        syncStatus: 'synced',
        syncAttempts: 0,
      },
      {
        id: 'late',
        shopName: 'Evening Pharmacy',
        outcome: 'follow_up',
        note: '',
        createdAt: '2026-12-18T11:45:00.000Z',
        visitDate: todayKey,
        syncStatus: 'pending',
        syncAttempts: 0,
      },
      {
        id: 'future',
        shopName: 'Tomorrow Depot',
        outcome: 'restock_needed',
        note: '',
        createdAt: '2026-12-19T08:00:00.000Z',
        visitDate: '2026-12-19',
        syncStatus: 'pending',
        syncAttempts: 0,
      },
    ];

    const filtered = filterTodaysVisits(visits, today);
    expect(filtered.map(v => v.id)).toEqual(['late', 'early']);
  });

  test('loads and saves network mode with safe fallback to auto', async () => {
    const storage = createMemoryStorage();
    expect(await loadNetworkMode(storage)).toBe('auto');

    await saveNetworkMode('offline', storage);
    expect(await loadNetworkMode(storage)).toBe('offline');

    await saveNetworkMode('flaky', storage);
    expect(await loadNetworkMode(storage)).toBe('flaky');

    await saveNetworkMode('online', storage);
    expect(await loadNetworkMode(storage)).toBe('online');

    await storage.setItem(NETWORK_MODE_STORAGE_KEY, 'unknown_mode');
    expect(await loadNetworkMode(storage)).toBe('auto');
  });
});
