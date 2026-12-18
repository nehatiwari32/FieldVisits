import AsyncStorage from '@react-native-async-storage/async-storage';
import {Visit} from '../types/visit';
import {StorageAdapter, loadVisits, saveVisits} from './visitStorage';
import {UploadResult} from './syncClient';

export const BASE_RETRY_DELAY_MS = 2000;
export const MAX_RETRY_DELAY_MS = 30000;
export const MAX_AUTO_RETRIES = 5;

export type VisitUploader = (visit: Visit) => Promise<UploadResult>;

export interface SyncQueueOptions {
  uploader: VisitUploader;
  storage?: StorageAdapter;
  nowMs?: () => number;
  /** When true, retries failed visits immediately regardless of backoff or max auto-retries. */
  forceRetry?: boolean;
  /** Optional single visit ID to sync/retry on demand. */
  targetVisitId?: string;
  /** Called whenever persisted visits change mid-sync so UI reflects live status. */
  onVisitsUpdated?: (visits: Visit[]) => void;
}

export interface SyncRunSummary {
  attempted: number;
  succeeded: number;
  failed: number;
  visits: Visit[];
}

export function computeRetryDelayMs(attemptNumber: number): number {
  const exponent = Math.max(0, attemptNumber - 1);
  const raw = BASE_RETRY_DELAY_MS * Math.pow(2, exponent);
  return Math.min(raw, MAX_RETRY_DELAY_MS);
}

export function isVisitEligibleForSync(
  visit: Visit,
  nowMs: number,
  forceRetry: boolean = false,
): boolean {
  if (visit.syncStatus === 'synced' || visit.syncStatus === 'syncing') {
    return false;
  }

  if (visit.syncStatus === 'pending') {
    return true;
  }

  // Status is 'failed'
  if (forceRetry) {
    return true;
  }

  if (visit.syncAttempts >= MAX_AUTO_RETRIES) {
    return false;
  }

  if (!visit.nextRetryAt) {
    return true;
  }

  return new Date(visit.nextRetryAt).getTime() <= nowMs;
}

function updateVisitInList(
  visits: Visit[],
  id: string,
  updater: (visit: Visit) => Visit,
): Visit[] {
  return visits.map(item => (item.id === id ? updater(item) : item));
}

/**
 * Processes all eligible pending/failed visits sequentially.
 * Persists after each state transition so nothing is lost if the app stops mid-queue.
 */
export async function syncPendingVisits(
  options: SyncQueueOptions,
): Promise<SyncRunSummary> {
  const storage = options.storage ?? AsyncStorage;
  const nowMs = options.nowMs ?? Date.now;
  const forceRetry = options.forceRetry ?? false;

  let visits = await loadVisits(storage);
  const currentTimeMs = nowMs();

  const candidates = visits.filter(visit => {
    if (options.targetVisitId && visit.id !== options.targetVisitId) {
      return false;
    }
    return isVisitEligibleForSync(visit, currentTimeMs, forceRetry);
  });

  if (candidates.length === 0) {
    return {
      attempted: 0,
      succeeded: 0,
      failed: 0,
      visits,
    };
  }

  let succeeded = 0;
  let failed = 0;

  for (const candidate of candidates) {
    visits = updateVisitInList(visits, candidate.id, current => ({
      ...current,
      syncStatus: 'syncing',
      lastSyncError: undefined,
    }));
    await saveVisits(visits, storage);
    options.onVisitsUpdated?.(visits);

    try {
      const result = await options.uploader(candidate);
      visits = updateVisitInList(visits, candidate.id, current => ({
        ...current,
        syncStatus: 'synced',
        syncedAt: result.syncedAt,
        lastSyncError: undefined,
        nextRetryAt: undefined,
      }));
      succeeded += 1;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown sync error';
      const attemptTimeMs = nowMs();

      visits = updateVisitInList(visits, candidate.id, current => {
        const nextAttempts = current.syncAttempts + 1;
        const delayMs = computeRetryDelayMs(nextAttempts);
        return {
          ...current,
          syncStatus: 'failed',
          syncAttempts: nextAttempts,
          lastSyncError: message,
          nextRetryAt: new Date(attemptTimeMs + delayMs).toISOString(),
        };
      });
      failed += 1;
    }

    await saveVisits(visits, storage);
    options.onVisitsUpdated?.(visits);
  }

  return {
    attempted: candidates.length,
    succeeded,
    failed,
    visits,
  };
}
