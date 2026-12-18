import {
  SyncNetworkError,
  isEffectiveOnline,
  uploadVisitStub,
} from '../src/services/syncClient';
import {Visit} from '../src/types/visit';

const sampleVisit: Visit = {
  id: 'v_stub',
  shopName: 'Stub Shop',
  outcome: 'sale_made',
  note: '2 crates',
  createdAt: '2026-12-18T10:00:00.000Z',
  visitDate: '2026-12-18',
  syncStatus: 'pending',
  syncAttempts: 0,
};

describe('syncClient', () => {
  test.each([
    ['auto', true, true],
    ['auto', false, false],
    ['offline', true, false],
    ['offline', false, false],
    ['online', true, true],
    ['online', false, true],
    ['flaky', true, true],
    ['flaky', false, true],
  ] as const)(
    'isEffectiveOnline(%s, deviceConnected=%s) === %s',
    (mode, deviceConnected, expected) => {
      expect(isEffectiveOnline(mode, deviceConnected)).toBe(expected);
    },
  );

  test('throws SyncNetworkError when offline via mode or device connectivity', async () => {
    await expect(
      uploadVisitStub(sampleVisit, {
        networkMode: 'offline',
        isDeviceConnected: true,
        latencyMs: 0,
      }),
    ).rejects.toThrow(SyncNetworkError);

    await expect(
      uploadVisitStub(sampleVisit, {
        networkMode: 'auto',
        isDeviceConnected: false,
        latencyMs: 0,
      }),
    ).rejects.toThrow('No network signal — queued locally');
  });

  test('succeeds when online and returns serverId + syncedAt', async () => {
    const result = await uploadVisitStub(sampleVisit, {
      networkMode: 'auto',
      isDeviceConnected: true,
      latencyMs: 0,
    });

    expect(result.serverId).toBe('srv_v_stub');
    expect(Number.isNaN(Date.parse(result.syncedAt))).toBe(false);
  });

  test('simulates 50% drops in flaky mode using randomFn', async () => {
    await expect(
      uploadVisitStub(sampleVisit, {
        networkMode: 'flaky',
        isDeviceConnected: false,
        latencyMs: 0,
        randomFn: () => 0.49,
      }),
    ).rejects.toThrow('Signal dropped mid-request (503)');

    await expect(
      uploadVisitStub(sampleVisit, {
        networkMode: 'flaky',
        isDeviceConnected: false,
        latencyMs: 0,
        randomFn: () => 0.5,
      }),
    ).resolves.toMatchObject({serverId: 'srv_v_stub'});
  });
});
