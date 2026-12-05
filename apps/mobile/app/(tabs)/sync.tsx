import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { EmptyState } from '@/components/EmptyState';
import { OutboxItem } from '@/components/OutboxItem';
import { Screen } from '@/components/Screen';
import { StatusPill } from '@/components/StatusPill';
import { useOutbox } from '@/hooks/useOutbox';
import { outboxRepository } from '@/repositories/outboxRepository';
import { syncEngine } from '@/services/syncEngine';
import { useNetworkStore } from '@/state/networkStore';
import { useSyncStore } from '@/state/syncStore';
import { FONT, palette, radius, spacing, type ColorRole } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

function statusRole(status: ReturnType<typeof useSyncStore.getState>['status']): ColorRole {
  switch (status) {
    case 'synced':
      return 'success';
    case 'conflict':
      return 'danger';
    case 'syncing':
      return 'info';
    case 'offline':
      return 'accent';
    default:
      return 'muted';
  }
}

function statusLabel(status: ReturnType<typeof useSyncStore.getState>['status']): string {
  switch (status) {
    case 'synced':
      return 'All synced';
    case 'conflict':
      return 'Conflicts detected';
    case 'syncing':
      return 'Syncing now';
    case 'offline':
      return 'Working offline';
    case 'error':
      return 'Sync error';
    default:
      return 'Ready';
  }
}

export default function SyncScreen() {
  const isOnline = useNetworkStore((s) => s.isOnline);
  const status = useSyncStore((s) => s.status);
  const isRunning = useSyncStore((s) => s.isRunning);
  const lastAttemptAt = useSyncStore((s) => s.lastAttemptAt);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const lastError = useSyncStore((s) => s.lastError);
  const { data: outbox } = useOutbox();

  async function resolve(entryId: number, resolution: 'KEEP_MINE' | 'KEEP_SERVER') {
    const entries = outbox?.conflicts ?? [];
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;
    await outboxRepository.resolveConflict(entry, resolution);
    syncEngine.scheduleSync();
  }

  const hasItems =
    (outbox?.pending.length ?? 0) > 0 ||
    (outbox?.conflicts.length ?? 0) > 0 ||
    (outbox?.failed.length ?? 0) > 0;

  return (
    <Screen>
      <ConnectivityBanner />
      <View style={styles.header}>
        <Text style={styles.title}>Sync health</Text>
        <Text style={styles.subtitle}>Outbox queue and conflict resolution</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <View style={styles.statusLeft}>
              <StatusPill label={statusLabel(status)} role={statusRole(status)} dot />
              <Text style={styles.statusDetail}>
                {lastSyncedAt ? `Last synced ${formatRelativeTime(lastSyncedAt)}` : 'Not synced yet'}
              </Text>
              {lastError ? (
                <Text style={styles.statusError} numberOfLines={2}>
                  {lastError}
                </Text>
              ) : null}
            </View>
            <Button
              title={isRunning ? 'Syncing...' : 'Sync now'}
              onPress={() => void syncEngine.syncNow('manual')}
              disabled={isRunning || !isOnline}
              loading={isRunning}
              icon="sync"
              size="md"
            />
          </View>
          {!isOnline ? (
            <View style={styles.networkHint}>
              <Ionicons name="cloud-offline-outline" size={15} color={palette.accent} />
              <Text style={styles.networkHintText}>
                You are offline. Changes will auto-push when connectivity returns.
              </Text>
            </View>
          ) : null}
        </View>

        {hasItems ? (
          <>
            {outbox!.pending.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Waiting to push</Text>
                  <Text style={styles.sectionCount}>{outbox!.pending.length}</Text>
                </View>
                <View style={styles.list}>
                  {outbox!.pending.map((entry) => (
                    <OutboxItem key={entry.id} entry={entry} />
                  ))}
                </View>
              </View>
            ) : null}

            {outbox!.conflicts.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Conflicts</Text>
                  <Text style={[styles.sectionCount, { color: palette.danger }]}>
                    {outbox!.conflicts.length}
                  </Text>
                </View>
                <View style={styles.list}>
                  {outbox!.conflicts.map((entry) => (
                    <OutboxItem
                      key={entry.id}
                      entry={entry}
                      onResolve={(r) => void resolve(entry.id, r)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {outbox!.failed.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Failed</Text>
                  <Text style={[styles.sectionCount, { color: palette.danger }]}>
                    {outbox!.failed.length}
                  </Text>
                </View>
                <View style={styles.list}>
                  {outbox!.failed.map((entry) => (
                    <OutboxItem key={entry.id} entry={entry} />
                  ))}
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="Queue is clear"
            message={
              lastAttemptAt
                ? `Last sync attempt ${formatRelativeTime(new Date(lastAttemptAt).toISOString())}.`
                : 'Local changes made offline will appear here.'
            }
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    fontFamily: FONT.display,
    fontSize: 23,
    letterSpacing: -0.5,
    color: palette.textPrimary,
  },
  subtitle: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textMuted,
    marginTop: 2,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  statusCard: {
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  statusLeft: {
    flex: 1,
    gap: 4,
  },
  statusDetail: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textMuted,
  },
  statusError: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.danger,
    marginTop: 2,
  },
  networkHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.accentDimBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  networkHintText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.accent,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 15,
    color: palette.textPrimary,
  },
  sectionCount: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    color: palette.textSecondary,
  },
  list: {
    gap: spacing.md,
  },
});
