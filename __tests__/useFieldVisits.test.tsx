import React from 'react';
import ReactTestRenderer, {act} from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {useFieldVisits, UseFieldVisitsResult} from '../src/hooks/useFieldVisits';
import * as syncClient from '../src/services/syncClient';
import {VISITS_STORAGE_KEY} from '../src/services/visitStorage';
import {Visit} from '../src/types/visit';

function flushMicrotasks(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function renderHook() {
  let latest!: UseFieldVisitsResult;
  function Harness() {
    latest = useFieldVisits();
    return null;
  }

  let renderer!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    renderer = ReactTestRenderer.create(<Harness />);
  });

  return {
    get current() {
      return latest;
    },
    unmount: () => {
      act(() => {
        renderer.unmount();
      });
    },
  };
}

describe('useFieldVisits hook', () => {
  let netListener: ((state: {isConnected: boolean; isInternetReachable: boolean | null}) => void) | null = null;

  beforeEach(async () => {
    jest.clearAllMocks();
    await (AsyncStorage as unknown as {clear: () => Promise<void>}).clear();
    netListener = null;

    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    (NetInfo.addEventListener as jest.Mock).mockImplementation(cb => {
      netListener = cb;
      return jest.fn();
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('starts in loading state and resolves after AsyncStorage + NetInfo bootstrap', async () => {
    let resolveFetch!: (val: {isConnected: boolean; isInternetReachable: boolean}) => void;
    (NetInfo.fetch as jest.Mock).mockImplementation(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve;
        }),
    );

    const hook = renderHook();
    expect(hook.current.isLoading).toBe(true);

    await act(async () => {
      resolveFetch({isConnected: true, isInternetReachable: true});
      await flushMicrotasks();
    });

    expect(hook.current.isLoading).toBe(false);
    expect(hook.current.isOnline).toBe(true);
    expect(hook.current.todaysVisits).toEqual([]);
    hook.unmount();
  });

  test('treats isInternetReachable=false as offline, queues visit locally, and auto-syncs when signal returns', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: false,
    });

    const uploadSpy = jest
      .spyOn(syncClient, 'uploadVisitStub')
      .mockImplementation(async visit => ({
        serverId: `srv_${visit.id}`,
        syncedAt: new Date().toISOString(),
      }));

    const hook = renderHook();
    await act(async () => {
      await flushMicrotasks();
    });

    expect(hook.current.isLoading).toBe(false);
    expect(hook.current.isDeviceConnected).toBe(false);
    expect(hook.current.isOnline).toBe(false);

    // Log a visit while offline -> stays cleanly in 'pending', zero upload calls
    await act(async () => {
      await hook.current.addVisit({
        shopName: 'Offline Corner Store',
        outcome: 'sale_made',
        note: 'Cash sale',
      });
      await flushMicrotasks();
    });

    expect(uploadSpy).not.toHaveBeenCalled();
    expect(hook.current.totalTodayCount).toBe(1);
    expect(hook.current.unsyncedTodayCount).toBe(1);
    expect(hook.current.todaysVisits[0].syncStatus).toBe('pending');

    // Device regains internet -> hook automatically syncs queued visit
    await act(async () => {
      netListener?.({isConnected: true, isInternetReachable: true});
      await flushMicrotasks();
    });

    expect(uploadSpy).toHaveBeenCalledTimes(1);
    expect(hook.current.syncedTodayCount).toBe(1);
    expect(hook.current.unsyncedTodayCount).toBe(0);
    expect(hook.current.todaysVisits[0].syncStatus).toBe('synced');
    hook.unmount();
  });

  test('supports simulated offline mode toggle and auto-syncs when switched back to auto', async () => {
    jest
      .spyOn(syncClient, 'uploadVisitStub')
      .mockImplementation(async (visit, ctx) => {
        if (ctx.networkMode === 'offline') {
          throw new syncClient.SyncNetworkError('No network signal — queued locally');
        }
        return {
          serverId: `srv_${visit.id}`,
          syncedAt: new Date().toISOString(),
        };
      });

    const hook = renderHook();
    await act(async () => {
      await flushMicrotasks();
    });

    await act(async () => {
      await hook.current.setNetworkMode('offline');
    });
    expect(hook.current.networkMode).toBe('offline');
    expect(hook.current.isOnline).toBe(false);

    await act(async () => {
      await hook.current.addVisit({
        shopName: 'Simulated Offline Shop',
        outcome: 'follow_up',
        note: 'Owner out',
      });
      await flushMicrotasks();
    });
    expect(hook.current.todaysVisits[0].syncStatus).toBe('pending');

    await act(async () => {
      await hook.current.setNetworkMode('auto');
      await flushMicrotasks();
    });

    expect(hook.current.isOnline).toBe(true);
    expect(hook.current.todaysVisits[0].syncStatus).toBe('synced');
    hook.unmount();
  });

  test('prevents duplicate concurrent uploads and supports targeted manual retryVisit', async () => {
    const failedVisit: Visit = {
      id: 'v_retry_target',
      shopName: 'Retry Market',
      outcome: 'restock_needed',
      note: '',
      createdAt: new Date().toISOString(),
      visitDate: new Date().toLocaleDateString('en-CA'),
      syncStatus: 'failed',
      syncAttempts: 5,
      lastSyncError: '503',
    };
    await AsyncStorage.setItem(
      VISITS_STORAGE_KEY,
      JSON.stringify([failedVisit]),
    );

    // Start offline so bootstrap doesn't sync immediately
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });

    let resolveUpload!: (val: {serverId: string; syncedAt: string}) => void;
    const uploadSpy = jest
      .spyOn(syncClient, 'uploadVisitStub')
      .mockImplementation(
        () =>
          new Promise(resolve => {
            resolveUpload = resolve;
          }),
      );

    const hook = renderHook();
    await act(async () => {
      await flushMicrotasks();
    });
    expect(hook.current.failedTodayCount).toBe(1);

    // Trigger retryVisit twice rapidly while upload is in-flight
    let p1!: Promise<void>;
    let p2!: Promise<void>;
    act(() => {
      p1 = hook.current.retryVisit('v_retry_target');
      p2 = hook.current.retryVisit('v_retry_target');
    });
    await act(async () => {
      await flushMicrotasks();
    });

    expect(uploadSpy).toHaveBeenCalledTimes(1);
    expect(hook.current.isSyncing).toBe(true);

    await act(async () => {
      resolveUpload({
        serverId: 'srv_v_retry_target',
        syncedAt: new Date().toISOString(),
      });
      await Promise.all([p1, p2]);
      await flushMicrotasks();
    });

    expect(hook.current.isSyncing).toBe(false);
    expect(hook.current.failedTodayCount).toBe(0);
    expect(hook.current.todaysVisits[0].syncStatus).toBe('synced');
    hook.unmount();
  });
});
