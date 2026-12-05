import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SyncSpinner } from './SyncSpinner';
import { useNetworkStore } from '@/state/networkStore';
import { useSyncStore } from '@/state/syncStore';
import { FONT, palette } from '@/theme';

interface BannerState {
  bg: string;
  fg: string;
  icon: 'checkmark-circle' | 'cloud-offline' | 'cloud-upload' | 'alert-circle' | null;
  text: string;
  spinner: boolean;
}

function resolveState(
  isOnline: boolean,
  status: ReturnType<typeof useSyncStore.getState>['status'],
  isRunning: boolean,
  phase: ReturnType<typeof useSyncStore.getState>['phase'],
  pendingCount: number,
  conflictCount: number,
): BannerState {
  const isSyncing = status === 'syncing' || isRunning;

  if (conflictCount > 0 || status === 'conflict') {
    return {
      bg: palette.dangerDimBg,
      fg: palette.danger,
      icon: 'alert-circle',
      text:
        conflictCount === 1
          ? '1 sync conflict - review required'
          : `${conflictCount} sync conflicts - review required`,
      spinner: false,
    };
  }
  if (isSyncing) {
    return {
      bg: palette.infoDimBg,
      fg: palette.info,
      icon: null,
      text: phase === 'push' ? 'Pushing local changes...' : 'Pulling updates...',
      spinner: true,
    };
  }
  if (!isOnline) {
    return {
      bg: palette.accentDimBg,
      fg: palette.accent,
      icon: 'cloud-offline',
      text:
        pendingCount > 0
          ? `${pendingCount} offline change${pendingCount === 1 ? '' : 's'} queued`
          : 'Working offline',
      spinner: false,
    };
  }
  if (pendingCount > 0) {
    return {
      bg: palette.accentDimBg,
      fg: palette.accent,
      icon: 'cloud-upload',
      text: `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync`,
      spinner: false,
    };
  }
  return {
    bg: palette.successDimBg,
    fg: palette.success,
    icon: 'checkmark-circle',
    text: 'Online & synced',
    spinner: false,
  };
}

/**
 * Global connectivity banner rendered at the top of every tab screen.
 * Colour + copy encode the four operational states:
 *   green  online & synced,  amber  offline / queued,  blue  syncing,  red  conflict.
 */
export function ConnectivityBanner() {
  const isOnline = useNetworkStore((s) => s.isOnline);
  const status = useSyncStore((s) => s.status);
  const isRunning = useSyncStore((s) => s.isRunning);
  const phase = useSyncStore((s) => s.phase);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);

  const state = resolveState(isOnline, status, isRunning, phase, pendingCount, conflictCount);
  const bgOpacity = useSharedValue(0);

  useEffect(() => {
    bgOpacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [state.text, bgOpacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: bgOpacity.value }));

  return (
    <Animated.View style={[styles.banner, { backgroundColor: state.bg }, animatedStyle]}>
      {state.spinner ? (
        <SyncSpinner color={state.fg} size={11} />
      ) : state.icon ? (
        <Ionicons name={state.icon} size={14} color={state.fg} />
      ) : null}
      <Text style={[styles.text, { color: state.fg }]} numberOfLines={1}>
        {state.text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  text: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 12.5,
    letterSpacing: 0.1,
  },
});
