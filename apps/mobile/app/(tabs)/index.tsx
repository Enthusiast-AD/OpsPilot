import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { EmptyState } from '@/components/EmptyState';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { StatusPill } from '@/components/StatusPill';
import { TaskCard } from '@/components/TaskCard';
import { useTasks } from '@/hooks/useTasks';
import { authService } from '@/services/authService';
import { useAuthStore } from '@/state/authStore';
import { useSyncStore } from '@/state/syncStore';
import { colorForRole, FONT, palette, radius, spacing } from '@/theme';
import { formatFullDay, initialsOf } from '@/utils/format';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const user = useAuthStore((s) => s.user);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const [accountOpen, setAccountOpen] = useState(false);

  const { data } = useTasks();
  const tasks = data ?? [];
  const active = tasks.filter((t) => t.status !== 'COMPLETED');
  const completed = tasks.filter((t) => t.status === 'COMPLETED');
  const firstName = user?.name?.split(' ')[0] ?? 'operator';

  function confirmSignOut() {
    const unsyncedCount = pendingCount + failedCount + conflictCount;
    const message =
      unsyncedCount > 0
        ? `You have ${unsyncedCount} unsynced item(s) on this device. Signing out will wipe local device data for security.`
        : 'Signing out clears all local workspace data from this device.';

    Alert.alert('Sign out of OpsPilot?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          setAccountOpen(false);
          void authService.logout();
        },
      },
    ]);
  }

  const stats = [
    { label: 'Active', value: active.length, role: 'info' as const, icon: 'flash-outline' as const, onPress: undefined },
    { label: 'Completed', value: completed.length, role: 'success' as const, icon: 'checkmark-done-outline' as const, onPress: undefined },
    { label: 'Queued', value: pendingCount, role: 'accent' as const, icon: 'cloud-upload-outline' as const, onPress: () => router.push('/sync') },
    { label: 'Conflicts', value: conflictCount, role: 'danger' as const, icon: 'alert-circle-outline' as const, onPress: conflictCount > 0 ? () => router.push('/sync') : undefined },
  ];

  return (
    <Screen>
      <ConnectivityBanner />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>{formatFullDay(new Date().toISOString())}</Text>
            <Text style={styles.title}>{greeting()}, {firstName}</Text>
          </View>
          <PressableScale
            onPress={() => setAccountOpen(true)}
            scaleTo={0.94}
            style={styles.avatar}
            accessibilityLabel="Account and security"
          >
            <Text style={styles.avatarText}>{user ? initialsOf(user.name) : '?'}</Text>
          </PressableScale>
        </View>

        <View style={styles.statsGrid}>
          {stats.map((stat) => (
            <PressableScale
              key={stat.label}
              onPress={stat.onPress}
              disabled={!stat.onPress}
              scaleTo={0.96}
              style={styles.statCard}
            >
              <View style={[styles.statIcon, { backgroundColor: `${colorForRole(stat.role)}1A` }]}>
                <Ionicons name={stat.icon} size={16} color={colorForRole(stat.role)} />
              </View>
              <Text style={[styles.statValue, { color: colorForRole(stat.role) }]}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </PressableScale>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Active tasks</Text>
          <PressableScale onPress={() => router.push('/tasks')} scaleTo={0.96}>
            <Text style={styles.sectionLink}>View all</Text>
          </PressableScale>
        </View>

        {active.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="Nothing in the field"
            message="New tasks assigned to you will appear here once synced."
          />
        ) : (
          <View style={styles.list}>
            {active.slice(0, 6).map((task) => (
              <TaskCard key={task.id} task={task} onPress={() => router.push(`/tasks/${task.id}`)} />
            ))}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={accountOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAccountOpen(false)}
      >
        <PressableScale style={styles.scrim} onPress={() => setAccountOpen(false)} scaleTo={1}>
          <View style={styles.sheet}>
            <View style={styles.accountHeader}>
              <View style={styles.accountAvatar}>
                <Text style={styles.avatarText}>{user ? initialsOf(user.name) : '?'}</Text>
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.accountName}>{user?.name ?? 'Operator'}</Text>
                <Text style={styles.accountEmail}>{user?.email ?? ''}</Text>
              </View>
              {user ? <StatusPill label={user.role} role="accent" /> : null}
            </View>

            <Button
              title="Lock workspace"
              variant="secondary"
              icon="lock-closed-outline"
              onPress={() => {
                setAccountOpen(false);
                void authService.lockWorkspace();
              }}
              fullWidth
            />
            <Button
              title="Sign out"
              variant="danger"
              icon="log-out-outline"
              onPress={confirmSignOut}
              fullWidth
            />
            <Button title="Close" variant="ghost" onPress={() => setAccountOpen(false)} fullWidth />
          </View>
        </PressableScale>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  eyebrow: {
    fontFamily: FONT.bodyMedium,
    fontSize: 11.5,
    color: palette.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  title: {
    fontFamily: FONT.display,
    fontSize: 23,
    letterSpacing: -0.5,
    color: palette.textPrimary,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    marginLeft: spacing.md,
  },
  avatarText: {
    fontFamily: FONT.monoBold,
    fontSize: 15,
    color: palette.accent,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.lg,
    gap: 2,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: {
    fontFamily: FONT.displayMedium,
    fontSize: 24,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 17,
    color: palette.textPrimary,
    letterSpacing: -0.2,
  },
  sectionLink: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 13,
    color: palette.accent,
  },
  list: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  scrim: {
    flex: 1,
    backgroundColor: palette.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: palette.overlayStrong,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  accountHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  accountAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  accountInfo: {
    flex: 1,
    gap: 2,
  },
  accountName: {
    fontFamily: FONT.displayMedium,
    fontSize: 16,
    color: palette.textPrimary,
  },
  accountEmail: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textSecondary,
  },
});
