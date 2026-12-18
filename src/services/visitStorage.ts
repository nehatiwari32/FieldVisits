import AsyncStorage from '@react-native-async-storage/async-storage';
import {NetworkMode, NewVisitInput, Visit} from '../types/visit';

export const VISITS_STORAGE_KEY = '@field_visits/visits_v1';
export const NETWORK_MODE_STORAGE_KEY = '@field_visits/network_mode_v1';

export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/**
 * Formats a Date into a local calendar YYYY-MM-DD key so "Today's Visits"
 * matches the agent's local day rather than UTC midnight.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function generateVisitId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `visit_${Date.now()}_${rand}`;
}

export async function loadVisits(
  storage: StorageAdapter = AsyncStorage,
): Promise<Visit[]> {
  const raw = await storage.getItem(VISITS_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    // Any visit left in 'syncing' when the app was terminated must be reset
    // to 'pending' so it is never stranded without syncing.
    return parsed.map((visit: Visit) =>
      visit.syncStatus === 'syncing'
        ? {...visit, syncStatus: 'pending'}
        : visit,
    );
  } catch {
    return [];
  }
}

export async function saveVisits(
  visits: Visit[],
  storage: StorageAdapter = AsyncStorage,
): Promise<void> {
  await storage.setItem(VISITS_STORAGE_KEY, JSON.stringify(visits));
}

export async function createAndSaveVisit(
  input: NewVisitInput,
  storage: StorageAdapter = AsyncStorage,
  now: Date = new Date(),
): Promise<{visit: Visit; visits: Visit[]}> {
  const existing = await loadVisits(storage);
  const visit: Visit = {
    id: generateVisitId(),
    shopName: input.shopName.trim(),
    outcome: input.outcome,
    note: input.note.trim(),
    photoUri: input.photoUri,
    createdAt: now.toISOString(),
    visitDate: getLocalDateKey(now),
    syncStatus: 'pending',
    syncAttempts: 0,
  };

  const nextVisits = [visit, ...existing];
  await saveVisits(nextVisits, storage);
  return {visit, visits: nextVisits};
}

export function filterTodaysVisits(
  visits: Visit[],
  now: Date = new Date(),
): Visit[] {
  const todayKey = getLocalDateKey(now);
  return visits
    .filter(visit => visit.visitDate === todayKey)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export async function loadNetworkMode(
  storage: StorageAdapter = AsyncStorage,
): Promise<NetworkMode> {
  const raw = await storage.getItem(NETWORK_MODE_STORAGE_KEY);
  if (
    raw === 'auto' ||
    raw === 'offline' ||
    raw === 'flaky' ||
    raw === 'online'
  ) {
    return raw;
  }
  return 'auto';
}

export async function saveNetworkMode(
  mode: NetworkMode,
  storage: StorageAdapter = AsyncStorage,
): Promise<void> {
  await storage.setItem(NETWORK_MODE_STORAGE_KEY, mode);
}
