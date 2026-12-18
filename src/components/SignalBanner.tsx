import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {NetworkMode} from '../types/visit';

interface SignalBannerProps {
  networkMode: NetworkMode;
  isDeviceConnected: boolean;
  isOnline: boolean;
  onSelectMode: (mode: NetworkMode) => void;
}

const MODE_CHOICES: Array<{mode: NetworkMode; label: string}> = [
  {mode: 'auto', label: 'Auto'},
  {mode: 'offline', label: 'Offline'},
  {mode: 'flaky', label: 'Flaky 50%'},
];

export function SignalBanner({
  networkMode,
  isDeviceConnected,
  isOnline,
  onSelectMode,
}: SignalBannerProps) {
  let bannerBg = '#ECFDF5';
  let bannerBorder = '#A7F3D0';
  let dotColor = '#10B981';
  let textColor = '#065F46';
  let statusText = 'Online — visits sync automatically';

  if (!isOnline) {
    bannerBg = '#FEF2F2';
    bannerBorder = '#FECACA';
    dotColor = '#EF4444';
    textColor = '#991B1B';
    statusText =
      networkMode === 'offline'
        ? 'Offline (simulated) — saving locally'
        : 'No signal — saving visits on phone';
  } else if (networkMode === 'flaky') {
    bannerBg = '#FFFBEB';
    bannerBorder = '#FDE68A';
    dotColor = '#F59E0B';
    textColor = '#92400E';
    statusText = 'Flaky signal sim — 50% failure & auto-retry';
  } else if (networkMode === 'auto' && isDeviceConnected) {
    statusText = 'Signal strong — auto-sync enabled';
  }

  return (
    <View
      style={[
        styles.container,
        {backgroundColor: bannerBg, borderColor: bannerBorder},
      ]}>
      <View style={styles.statusRow}>
        <View style={[styles.dot, {backgroundColor: dotColor}]} />
        <Text style={[styles.statusText, {color: textColor}]} numberOfLines={1}>
          {statusText}
        </Text>
      </View>

      <View style={styles.controlsRow}>
        <Text style={[styles.simLabel, {color: textColor}]}>Signal:</Text>
        <View style={styles.pillGroup}>
          {MODE_CHOICES.map(choice => {
            const active = networkMode === choice.mode;
            return (
              <Pressable
                key={choice.mode}
                onPress={() => onSelectMode(choice.mode)}
                style={[styles.pill, active && styles.pillActive]}
                accessibilityRole="button"
                accessibilityState={{selected: active}}>
                <Text
                  style={[styles.pillText, active && styles.pillTextActive]}>
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  simLabel: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.85,
  },
  pillGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.12)',
  },
  pillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
});
