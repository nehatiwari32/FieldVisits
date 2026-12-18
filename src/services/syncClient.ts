import {NetworkMode, Visit} from '../types/visit';

export class SyncNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncNetworkError';
  }
}

export interface UploadResult {
  serverId: string;
  syncedAt: string;
}

export interface UploadContext {
  networkMode: NetworkMode;
  isDeviceConnected: boolean;
  latencyMs?: number;
  randomFn?: () => number;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function isEffectiveOnline(
  networkMode: NetworkMode,
  isDeviceConnected: boolean,
): boolean {
  if (networkMode === 'offline') {
    return false;
  }
  if (networkMode === 'online' || networkMode === 'flaky') {
    return true;
  }
  return isDeviceConnected;
}

/**
 * Local stub representing the remote visit-ingestion API.
 * Simulates realistic latency, offline failures, and intermittent 503 drops
 * when `networkMode === 'flaky'`.
 */
export async function uploadVisitStub(
  visit: Visit,
  context: UploadContext,
): Promise<UploadResult> {
  const latency = context.latencyMs ?? 450;
  if (latency > 0) {
    await delay(latency);
  }

  if (!isEffectiveOnline(context.networkMode, context.isDeviceConnected)) {
    throw new SyncNetworkError('No network signal — queued locally');
  }

  if (context.networkMode === 'flaky') {
    const roll = (context.randomFn ?? Math.random)();
    if (roll < 0.5) {
      throw new SyncNetworkError('Signal dropped mid-request (503)');
    }
  }

  return {
    serverId: `srv_${visit.id}`,
    syncedAt: new Date().toISOString(),
  };
}
