import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { ApiClientError, NetworkError } from '@/services/apiClient';
import { authService } from '@/services/authService';
import { syncEngine } from '@/services/syncEngine';
import { useNetworkStore } from '@/state/networkStore';
import { useSyncStore } from '@/state/syncStore';
import { FONT, palette, radius, spacing } from '@/theme';

export default function LoginScreen() {
  const isOnline = useNetworkStore((s) => s.isOnline);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const { mode } = await authService.login(email, password, remember);
      if (mode === 'online') {
        // Initial sync onboarding: pull the worker's workspace into SQLite.
        // The full-screen "Preparing your workspace" overlay lives in the root
        // layout and hides once this first cycle finishes.
        useSyncStore.getState().setInitialSyncDone(false);
        await syncEngine.syncNow('login');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err instanceof NetworkError) {
        setError('Could not reach the server. Check your connection or use a saved offline session.');
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brand}>
            <View style={styles.mark}>
              <View style={styles.markCore} />
            </View>
            <Text style={styles.wordmark}>OpsPilot</Text>
            <Text style={styles.tagline}>Field operations, under your thumb.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Sign in to your workspace</Text>
            <Text style={styles.subtitle}>
              {isOnline
                ? 'Your tasks and evidence sync automatically.'
                : 'You are offline. Use a saved session to continue working.'}
            </Text>

            <TextField
              label="Work email"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              placeholder="you@company.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
            />

            <TextField
              label="Password"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError(null);
              }}
              placeholder="••••••••"
              secureToggle
              textContentType="password"
              autoComplete="password"
            />

            <PressableScale
              onPress={() => setRemember((r) => !r)}
              style={styles.rememberRow}
              scaleTo={0.98}
            >
              <View style={[styles.track, remember && styles.trackOn]}>
                <View style={[styles.knob, remember && styles.knobOn]} />
              </View>
              <Text style={styles.rememberText}>Remember me for offline sign-in</Text>
            </PressableScale>

            {error ? (
              <View style={styles.errorWrap}>
                <Ionicons name="alert-circle" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Button
              title={isOnline ? 'Sign in' : 'Sign in offline'}
              onPress={handleSubmit}
              loading={submitting}
              disabled={!canSubmit}
              size="lg"
              fullWidth
              style={styles.submit}
            />

            {!isOnline ? (
              <Text style={styles.offlineHint}>
                Offline sign-in requires a remembered session on this device.
              </Text>
            ) : null}
          </View>

          <Text style={styles.footer}>Secure · Local-first · Tenant isolated</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: palette.bg,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  brand: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  mark: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  markCore: {
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: palette.accent,
    transform: [{ rotate: '45deg' }],
  },
  wordmark: {
    fontFamily: FONT.display,
    fontSize: 26,
    letterSpacing: -0.8,
    color: palette.textPrimary,
  },
  tagline: {
    fontFamily: FONT.body,
    fontSize: 13.5,
    color: palette.textMuted,
    marginTop: 4,
  },
  card: {
    backgroundColor: palette.surface,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    fontFamily: FONT.displayMedium,
    fontSize: 19,
    color: palette.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FONT.body,
    fontSize: 13,
    lineHeight: 19,
    color: palette.textSecondary,
    marginTop: -spacing.sm,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  track: {
    width: 44,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.border,
    padding: 3,
  },
  trackOn: {
    backgroundColor: palette.accent,
  },
  knob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: palette.textPrimary,
  },
  knobOn: {
    backgroundColor: palette.textOnAccent,
    transform: [{ translateX: 18 }],
  },
  rememberText: {
    fontFamily: FONT.bodyMedium,
    fontSize: 13.5,
    color: palette.textSecondary,
    flex: 1,
  },
  errorWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: palette.dangerDimBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 13,
    color: palette.danger,
    lineHeight: 18,
  },
  submit: {
    marginTop: spacing.sm,
  },
  offlineHint: {
    fontFamily: FONT.body,
    fontSize: 12,
    color: palette.textMuted,
    textAlign: 'center',
  },
  footer: {
    fontFamily: FONT.bodyMedium,
    fontSize: 11.5,
    color: palette.textMuted,
    textAlign: 'center',
    marginTop: spacing.xl,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
