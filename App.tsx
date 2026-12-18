import React, {useEffect, useState} from 'react';
import {BackHandler, StatusBar, StyleSheet} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {useFieldVisits} from './src/hooks/useFieldVisits';
import {LogVisitScreen} from './src/screens/LogVisitScreen';
import {TodayVisitsScreen} from './src/screens/TodayVisitsScreen';

type ScreenName = 'today' | 'log';

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <FieldVisitsApp />
    </SafeAreaProvider>
  );
}

function FieldVisitsApp() {
  const [activeScreen, setActiveScreen] = useState<ScreenName>('today');
  const {
    todaysVisits,
    totalTodayCount,
    syncedTodayCount,
    unsyncedTodayCount,
    isLoading,
    isSyncing,
    networkMode,
    isDeviceConnected,
    isOnline,
    setNetworkMode,
    addVisit,
    syncAllNow,
    retryVisit,
  } = useFieldVisits();

  useEffect(() => {
    if (activeScreen !== 'log') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setActiveScreen('today');
      return true;
    });
    return () => sub.remove();
  }, [activeScreen]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {activeScreen === 'today' ? (
        <TodayVisitsScreen
          visits={todaysVisits}
          totalTodayCount={totalTodayCount}
          syncedTodayCount={syncedTodayCount}
          unsyncedTodayCount={unsyncedTodayCount}
          isLoading={isLoading}
          isSyncing={isSyncing}
          networkMode={networkMode}
          isDeviceConnected={isDeviceConnected}
          isOnline={isOnline}
          onSelectNetworkMode={setNetworkMode}
          onPressLogVisit={() => setActiveScreen('log')}
          onSyncAll={syncAllNow}
          onRetryVisit={retryVisit}
        />
      ) : (
        <LogVisitScreen
          isOnline={isOnline}
          onCancel={() => setActiveScreen('today')}
          onSave={async input => {
            await addVisit(input);
            setActiveScreen('today');
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F8',
  },
});

export default App;
