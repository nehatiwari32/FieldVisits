import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import NetInfo from '@react-native-community/netinfo';
import {
  NetworkMode,
  NewVisitInput,
  Visit,
} from '../types/visit';
import {
  createAndSaveVisit,
  filterTodaysVisits,
  loadNetworkMode,
  loadVisits,
  saveNetworkMode,
} from '../services/visitStorage';
import {isEffectiveOnline, uploadVisitStub} from '../services/syncClient';
import {syncPendingVisits} from '../services/syncEngine';

export interface UseFieldVisitsResult {
  todaysVisits: Visit[];
  totalTodayCount: number;
  syncedTodayCount: number;
  unsyncedTodayCount: number;
  failedTodayCount: number;
  isLoading: boolean;
  isSyncing: boolean;
  networkMode: NetworkMode;
  isDeviceConnected: boolean;
  isOnline: boolean;
  setNetworkMode: (mode: NetworkMode) => Promise<void>;
  addVisit: (input: NewVisitInput) => Promise<Visit>;
  syncAllNow: () => Promise<void>;
  retryVisit: (visitId: string) => Promise<void>;
}

export function useFieldVisits(): UseFieldVisitsResult {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [networkMode, setNetworkModeState] = useState<NetworkMode>('auto');
  const [isDeviceConnected, setIsDeviceConnected] = useState(true);

  const isOnline = isEffectiveOnline(networkMode, isDeviceConnected);

  // Refs prevent stale closures inside async sync loops and NetInfo callbacks.
  const isOnlineRef = useRef(isOnline);
  const networkModeRef = useRef(networkMode);
  const isDeviceConnectedRef = useRef(isDeviceConnected);
  const syncInFlightRef = useRef(false);
  const queuedSyncOptionsRef = useRef<{forceRetry?: boolean} | null>(null);
  const prevOnlineRef = useRef<boolean | null>(null);

  isOnlineRef.current = isOnline;
  networkModeRef.current = networkMode;
  isDeviceConnectedRef.current = isDeviceConnected;

  const runSync = useCallback(
    async (opts?: {forceRetry?: boolean; targetVisitId?: string}) => {
      if (syncInFlightRef.current) {
        // Remember if a forced retry was requested while a pass was active.
        if (!opts?.targetVisitId) {
          queuedSyncOptionsRef.current = {
            forceRetry:
              queuedSyncOptionsRef.current?.forceRetry || opts?.forceRetry,
          };
        }
        return;
      }

      syncInFlightRef.current = true;
      setIsSyncing(true);

      try {
        const summary = await syncPendingVisits({
          forceRetry: opts?.forceRetry,
          targetVisitId: opts?.targetVisitId,
          uploader: visit =>
            uploadVisitStub(visit, {
              networkMode: networkModeRef.current,
              isDeviceConnected: isDeviceConnectedRef.current,
            }),
          onVisitsUpdated: updated => {
            setVisits(updated);
          },
        });
        setVisits(summary.visits);
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);

        const queued = queuedSyncOptionsRef.current;
        if (queued) {
          queuedSyncOptionsRef.current = null;
          runSync(queued);
        }
      }
    },
    [],
  );

  // Initial load from AsyncStorage + NetInfo subscription.
  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      const [storedVisits, storedMode, netState] = await Promise.all([
        loadVisits(),
        loadNetworkMode(),
        NetInfo.fetch(),
      ]);

      if (!mounted) {
        return;
      }

      const connected = Boolean(
        netState.isConnected && netState.isInternetReachable !== false,
      );
      setVisits(storedVisits);
      setNetworkModeState(storedMode);
      setIsDeviceConnected(connected);
      setIsLoading(false);

      networkModeRef.current = storedMode;
      isDeviceConnectedRef.current = connected;
      const onlineAtBoot = isEffectiveOnline(storedMode, connected);
      isOnlineRef.current = onlineAtBoot;
      prevOnlineRef.current = onlineAtBoot;

      if (onlineAtBoot) {
        runSync();
      }
    }

    bootstrap();

    const unsubscribe = NetInfo.addEventListener(state => {
      const connected = Boolean(
        state.isConnected && state.isInternetReachable !== false,
      );
      setIsDeviceConnected(connected);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [runSync]);

  // Trigger immediate retry when connectivity comes back.
  useEffect(() => {
    if (isLoading) {
      return;
    }
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (isOnline && wasOnline === false) {
      runSync({forceRetry: true});
    } else if (isOnline && wasOnline === true && networkMode === 'online') {
      runSync({forceRetry: true});
    }
  }, [isOnline, isLoading, networkMode, runSync]);

  // Background retry timer for exponential backoff when online with queued items.
  const hasUnsyncedVisits = useMemo(
    () =>
      visits.some(
        v =>
          v.syncStatus === 'pending' ||
          v.syncStatus === 'failed' ||
          v.syncStatus === 'syncing',
      ),
    [visits],
  );

  useEffect(() => {
    if (isLoading || !hasUnsyncedVisits || !isOnline) {
      return;
    }

    const interval = setInterval(() => {
      runSync();
    }, 2000);

    return () => clearInterval(interval);
  }, [isLoading, hasUnsyncedVisits, isOnline, runSync]);

  const setNetworkMode = useCallback(
    async (mode: NetworkMode) => {
      setNetworkModeState(mode);
      networkModeRef.current = mode;
      await saveNetworkMode(mode);
      if (isEffectiveOnline(mode, isDeviceConnectedRef.current)) {
        runSync({forceRetry: true});
      }
    },
    [runSync],
  );

  const addVisit = useCallback(
    async (input: NewVisitInput): Promise<Visit> => {
      const {visit, visits: updated} = await createAndSaveVisit(input);
      setVisits(updated);
      // Only kick off immediate background sync when signal is available;
      // otherwise keep the visit cleanly in 'pending' until connectivity returns.
      if (isOnlineRef.current) {
        runSync();
      }
      return visit;
    },
    [runSync],
  );

  const syncAllNow = useCallback(async () => {
    await runSync({forceRetry: true});
  }, [runSync]);

  const retryVisit = useCallback(
    async (visitId: string) => {
      await runSync({forceRetry: true, targetVisitId: visitId});
    },
    [runSync],
  );

  const todaysVisits = useMemo(() => filterTodaysVisits(visits), [visits]);

  const syncedTodayCount = useMemo(
    () => todaysVisits.filter(v => v.syncStatus === 'synced').length,
    [todaysVisits],
  );

  const failedTodayCount = useMemo(
    () => todaysVisits.filter(v => v.syncStatus === 'failed').length,
    [todaysVisits],
  );

  const unsyncedTodayCount = todaysVisits.length - syncedTodayCount;

  return {
    todaysVisits,
    totalTodayCount: todaysVisits.length,
    syncedTodayCount,
    unsyncedTodayCount,
    failedTodayCount,
    isLoading,
    isSyncing,
    networkMode,
    isDeviceConnected,
    isOnline,
    setNetworkMode,
    addVisit,
    syncAllNow,
    retryVisit,
  };
}
