import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { StatusPill } from './StatusPill';
import { FONT, palette, radius, spacing, type ColorRole } from '@/theme';
import type { OutboxEntry } from '@/types';
import { formatRelativeTime } from '@/utils/format';

interface OutboxItemProps {
  entry: OutboxEntry;
  onResolve?: (resolution: 'KEEP_MINE' | 'KEEP_SERVER') => void;
}

function actionMeta(entry: OutboxEntry): { icon: keyof typeof Ionicons.glyphMap; label: string } {
  if (entry.table === 'Escalation') return { icon: 'flag-outline', label: 'Escalate task' };
  if (entry.table === 'Task') {
    switch (entry.action) {
      case 'CREATE':
        return { icon: 'add-circle-outline', label: 'Create task' };
      case 'DELETE':
        return { icon: 'trash-outline', label: 'Delete task' };
      default:
        return { icon: 'create-outline', label: 'Update task' };
    }
  }
  switch (entry.action) {
    case 'CREATE':
      return { icon: 'list-outline', label: 'Add checklist item' };
    case 'DELETE':
      return { icon: 'trash-outline', label: 'Remove checklist item' };
    default:
      return { icon: 'checkbox-outline', label: 'Update checklist' };
  }
}

function payloadSummary(entry: OutboxEntry): string {
  const p = entry.payload;
  if (entry.table === 'Task') {
    if (typeof p.status === 'string') return `Status → ${p.status.replace(/_/g, ' ')}`;
    if (typeof p.title === 'string') return p.title;
    return entry.recordId;
  }
  if (entry.table === 'Escalation') return 'Blocked - waiting for supervisor';
  if (typeof p.isCompleted === 'boolean') return p.isCompleted ? 'Marked complete' : 'Marked incomplete';
  if (typeof p.content === 'string') return p.content;
  return entry.recordId;
}

const STATUS_ROLE: Record<OutboxEntry['status'], ColorRole> = {
  PENDING: 'accent',
  CONFLICT: 'danger',
  FAILED: 'danger',
  DONE: 'success',
};

export function OutboxItem({ entry, onResolve }: OutboxItemProps) {
  const meta = actionMeta(entry);
  const summary = payloadSummary(entry);

  return (
    <View style={styles.item}>
      <View style={styles.iconWrap}>
        <Ionicons name={meta.icon} size={18} color={palette.textSecondary} />
      </View>

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={styles.action}>{meta.label}</Text>
          <StatusPill label={entry.status} role={STATUS_ROLE[entry.status]} uppercase />
        </View>
        <Text style={styles.summary} numberOfLines={1}>
          {summary}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{entry.recordId.slice(0, 8)}</Text>
          <Text style={styles.dot}>·</Text>
          <Text style={styles.metaText}>{formatRelativeTime(entry.createdAt)}</Text>
          {entry.attempts > 0 ? (
            <>
              <Text style={styles.dot}>·</Text>
              <Text style={styles.metaText}>{entry.attempts} attempt{entry.attempts === 1 ? '' : 's'}</Text>
            </>
          ) : null}
        </View>
        {entry.error ? <Text style={styles.error} numberOfLines={2}>{entry.error}</Text> : null}

        {entry.status === 'CONFLICT' && onResolve ? (
          <View style={styles.actions}>
            <Button
              title="Keep my version"
              onPress={() => onResolve('KEEP_MINE')}
              size="sm"
              style={styles.actionButton}
            />
            <Button
              title="Use server version"
              onPress={() => onResolve('KEEP_SERVER')}
              size="sm"
              variant="secondary"
              style={styles.actionButton}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.lg,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.border,
  },
  body: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  action: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 14,
    color: palette.textPrimary,
  },
  summary: {
    fontFamily: FONT.body,
    fontSize: 13,
    color: palette.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontFamily: FONT.mono,
    fontSize: 11,
    color: palette.textMuted,
  },
  dot: {
    color: palette.textMuted,
    fontSize: 11,
  },
  error: {
    fontFamily: FONT.body,
    fontSize: 12,
    color: palette.danger,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
});
