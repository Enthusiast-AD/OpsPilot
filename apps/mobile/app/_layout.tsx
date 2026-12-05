import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { useLoadedFonts } from '@/theme/fonts';
import { useAuthStore } from '@/state/authStore';
import { useNetworkStore } from '@/state/networkStore';
import { useSyncStore } from '@/state/syncStore';
import { authService } from '@/services/authService';
import { syncEngine } from '@/services/syncEngine';
import { setupBackgroundSync } from '@/services/backgroundSync';
import { setupNotificationHandler, subscribeToNotificationResponses } from '@/services/notifications';
import { subscribeToTables } from '@/db/client';
import { FONT, palette, radius, spacing } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function LockScreenOverlay() {
  const user = useAuthStore((s) => s.user);
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBiometricUnlock() {
    setError(null);
    setUnlocking(true);
    try {
      const outcome = await authService.unlockWithBiometrics();
      if (outcome === 'unavailable') {
        setError('Biometrics not enrolled on this device. Enter your password below.');
      } else if (outcome === 'failed') {
        setError('Biometric verification failed. Try again or enter your password.');
      }
    } finally {
      setUnlocking(false);
    }
  }

  async function handlePasswordUnlock() {
    if (!password || unlocking) return;
    setError(null);
    setUnlocking(true);
    try {
      const ok = await authService.unlockWithPassword(password);
      if (ok) {
        setPassword('');
      } else {
        setError('Incorrect password or server unreachable without saved offline credentials.');
      }
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.lockOverlay}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.lockCard}>
        <View style={styles.lockIcon}>
          <Ionicons name="lock-closed" size={26} color={palette.accent} />
        </View>
        <Text style={styles.lockTitle}>Workspace locked</Text>
        <Text style={styles.lockSubtitle}>
          {user ? `${user.name} · ${user.email}` : 'Verify your identity to resume'}
        </Text>

        <Button
          title="Unlock with Face ID / Passcode"
          icon="finger-print-outline"
          onPress={() => void handleBiometricUnlock()}
          loading={unlocking}
          size="lg"
          fullWidth
        />

        <View style={styles.lockDivider}>
          <View style={styles.lockLine} />
          <Text style={styles.lockOr}>or password</Text>
          <View style={styles.lockLine} />
        </View>

        <TextField
          label="Password"
          value={password}
          onChangeText={(t) => {
            setPassword(t);
            setError(null);
          }}
          placeholder="••••••••"
          secureToggle
        />

        {error ? <Text style={styles.lockError}>{error}</Text> : null}

        <Button
          title="Unlock with password"
          variant="secondary"
          onPress={() => void handlePasswordUnlock()}
          disabled={!password || unlocking}
          fullWidth
        />

        <Button
          title="Sign out & switch account"
          variant="ghost"
          onPress={() => void authService.logout()}
          fullWidth
        />
      </View>
    </KeyboardAvoidingView>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useLoadedFonts();
  const authStatus = useAuthStore((s) => s.status);
  const isLocked = useAuthStore((s) => s.isLocked);
  const initialSyncDone = useSyncStore((s) => s.initialSyncDone);

  const fontsReady = fontsLoaded || fontError != null;

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);

  useEffect(() => {
    void authService.bootstrap().catch(() => {
      useAuthStore.getState().setHydrated(null, null, null, false);
    });
  }, []);

  useEffect(() => {
    const unsubNet = NetInfo.addEventListener((state) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      useNetworkStore.getState().setStatus(online, state.isInternetReachable ?? null);
      if (online) void syncEngine.syncNow('netinfo');
    });
    return () => {
      unsubNet();
    };
  }, []);

  useEffect(() => {
    const unsubDb = subscribeToTables(
      ['outbox', 'attachments', 'checklist_items', 'tasks'],
      () => {
        void useSyncStore.getState().refreshCounts();
      },
    );
    void useSyncStore.getState().refreshCounts();
    return unsubDb;
  }, []);

  useEffect(() => {
    void setupBackgroundSync();
    void setupNotificationHandler();
    const unsubNotif = subscribeToNotificationResponses((taskId) => {
      router.push(`/tasks/${taskId}`);
    });
    return unsubNotif;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (useAuthStore.getState().status === 'loading') {
        useAuthStore.getState().setHydrated(null, null, null, false);
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  if (!fontsReady || authStatus === 'loading') {
    return null;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
        }}
      >
        <Stack.Protected guard={authStatus === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="tasks/[id]" />
          <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen
            name="modal/escalate"
            options={{ presentation: 'transparentModal', animation: 'fade' }}
          />
        </Stack.Protected>
        <Stack.Protected guard={authStatus !== 'signedIn'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>

      {authStatus === 'signedIn' && !initialSyncDone ? (
        <View style={styles.onboarding}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={styles.onboardingTitle}>Preparing your workspace</Text>
          <Text style={styles.onboardingText}>Syncing your tasks and checklist history...</Text>
        </View>
      ) : null}

      {authStatus === 'signedIn' && isLocked ? <LockScreenOverlay /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  onboarding: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.overlayStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 32,
    zIndex: 100,
  },
  onboardingTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 18,
    color: palette.textPrimary,
    marginTop: 8,
  },
  onboardingText: {
    fontFamily: FONT.body,
    fontSize: 13.5,
    color: palette.textSecondary,
    textAlign: 'center',
  },
  lockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    zIndex: 200,
  },
  lockCard: {
    width: '100%',
    backgroundColor: palette.surface,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    padding: spacing.xl,
    gap: spacing.md,
  },
  lockIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: palette.accentDimBg,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  lockTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 20,
    color: palette.textPrimary,
    textAlign: 'center',
  },
  lockSubtitle: {
    fontFamily: FONT.body,
    fontSize: 13,
    color: palette.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  lockDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  lockLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
  },
  lockOr: {
    fontFamily: FONT.body,
    fontSize: 12,
    color: palette.textMuted,
  },
  lockError: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    color: palette.danger,
    textAlign: 'center',
  },
});
