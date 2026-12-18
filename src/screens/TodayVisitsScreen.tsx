import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {NetworkMode, Visit} from '../types/visit';
import {SignalBanner} from '../components/SignalBanner';
import {VisitCard} from '../components/VisitCard';

interface TodayVisitsScreenProps {
  visits: Visit[];
  totalTodayCount: number;
  syncedTodayCount: number;
  unsyncedTodayCount: number;
  isLoading: boolean;
  isSyncing: boolean;
  networkMode: NetworkMode;
  isDeviceConnected: boolean;
  isOnline: boolean;
  onSelectNetworkMode: (mode: NetworkMode) => void;
  onPressLogVisit: () => void;
  onSyncAll: () => void;
  onRetryVisit: (visitId: string) => void;
}

function formatTodayHeading(): string {
  return new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function TodayVisitsScreen({
  visits,
  totalTodayCount,
  syncedTodayCount,
  unsyncedTodayCount,
  isLoading,
  isSyncing,
  networkMode,
  isDeviceConnected,
  isOnline,
  onSelectNetworkMode,
  onPressLogVisit,
  onSyncAll,
  onRetryVisit,
}: TodayVisitsScreenProps) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Today&apos;s Visits</Text>
          <Text style={styles.subtitle}>{formatTodayHeading()}</Text>
        </View>

        {unsyncedTodayCount > 0 ? (
          <Pressable
            onPress={onSyncAll}
            disabled={isSyncing}
            style={[
              styles.syncButton,
              isSyncing && styles.syncButtonDisabled,
            ]}
            accessibilityRole="button">
            {isSyncing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.syncButtonText}>
                Sync ({unsyncedTodayCount})
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>

      <SignalBanner
        networkMode={networkMode}
        isDeviceConnected={isDeviceConnected}
        isOnline={isOnline}
        onSelectMode={onSelectNetworkMode}
      />

      {totalTodayCount > 0 ? (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {totalTodayCount} {totalTodayCount === 1 ? 'visit' : 'visits'} today
          </Text>
          <Text style={styles.summaryCounts}>
            {syncedTodayCount} synced · {unsyncedTodayCount} queued
          </Text>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0F172A" />
          <Text style={styles.loadingText}>Loading saved visits...</Text>
        </View>
      ) : (
        <FlatList
          data={visits}
          keyExtractor={item => item.id}
          renderItem={({item}) => (
            <VisitCard visit={item} onRetry={onRetryVisit} />
          )}
          contentContainerStyle={
            visits.length === 0 ? styles.emptyListContent : styles.listContent
          }
          refreshControl={
            <RefreshControl refreshing={isSyncing} onRefresh={onSyncAll} />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No visits logged today</Text>
              <Text style={styles.emptyBody}>
                Tap the button below after visiting a shop. Visits are saved
                directly on your phone first and sync automatically whenever
                signal returns.
              </Text>
            </View>
          }
        />
      )}

      <View style={styles.footer}>
        <Pressable
          onPress={onPressLogVisit}
          style={styles.primaryCta}
          accessibilityRole="button">
          <Text style={styles.primaryCtaText}>+ Log a Visit</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  syncButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 90,
    alignItems: 'center',
  },
  syncButtonDisabled: {
    opacity: 0.7,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  summaryCounts: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  listContent: {
    paddingBottom: 16,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 14,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
  },
  footer: {
    paddingTop: 10,
    paddingBottom: 12,
  },
  primaryCta: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
    elevation: 3,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
