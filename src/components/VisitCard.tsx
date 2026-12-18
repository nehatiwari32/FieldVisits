import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {Visit, getOutcomeMeta} from '../types/visit';

interface VisitCardProps {
  visit: Visit;
  onRetry: (visitId: string) => void;
}

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}

export function VisitCard({visit, onRetry}: VisitCardProps) {
  const outcome = getOutcomeMeta(visit.outcome);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.shopName} numberOfLines={2}>
            {visit.shopName}
          </Text>
          <Text style={styles.timeText}>{formatTime(visit.createdAt)}</Text>
        </View>
        <View
          style={[styles.outcomeBadge, {backgroundColor: outcome.badgeBg}]}>
          <Text style={[styles.outcomeText, {color: outcome.badgeText}]}>
            {outcome.label}
          </Text>
        </View>
      </View>

      {visit.note.length > 0 ? (
        <Text style={styles.noteText}>{visit.note}</Text>
      ) : null}

      {visit.photoUri ? (
        <Image
          source={{uri: visit.photoUri}}
          style={styles.photoPreview}
          resizeMode="cover"
          accessibilityLabel={`Shop front photo for ${visit.shopName}`}
        />
      ) : null}

      <View style={styles.syncFooter}>
        {visit.syncStatus === 'synced' ? (
          <View style={styles.syncStateRow}>
            <View style={[styles.syncDot, styles.dotSynced]} />
            <Text style={styles.syncedText}>
              Synced
              {visit.syncedAt ? ` at ${formatTime(visit.syncedAt)}` : ''}
            </Text>
          </View>
        ) : null}

        {visit.syncStatus === 'syncing' ? (
          <View style={styles.syncStateRow}>
            <ActivityIndicator size="small" color="#2563EB" />
            <Text style={styles.syncingText}>Syncing to server...</Text>
          </View>
        ) : null}

        {visit.syncStatus === 'pending' ? (
          <View style={styles.syncStateRow}>
            <View style={[styles.syncDot, styles.dotPending]} />
            <Text style={styles.pendingText}>
              Saved on phone — waiting to sync
            </Text>
          </View>
        ) : null}

        {visit.syncStatus === 'failed' ? (
          <View style={styles.failedContainer}>
            <View style={styles.failedInfo}>
              <View style={[styles.syncDot, styles.dotFailed]} />
              <Text style={styles.failedText} numberOfLines={2}>
                Sync failed ({visit.syncAttempts}x)
                {visit.lastSyncError ? ` · ${visit.lastSyncError}` : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => onRetry(visit.id)}
              style={styles.retryButton}
              accessibilityRole="button">
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: {width: 0, height: 2},
    elevation: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  titleBlock: {
    flex: 1,
  },
  shopName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  timeText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  outcomeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  outcomeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  noteText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  photoPreview: {
    marginTop: 10,
    width: '100%',
    height: 140,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  syncFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  syncStateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotSynced: {
    backgroundColor: '#10B981',
  },
  dotPending: {
    backgroundColor: '#F59E0B',
  },
  dotFailed: {
    backgroundColor: '#EF4444',
  },
  syncedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  syncingText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  pendingText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  failedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  failedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  failedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    flex: 1,
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#DC2626',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
