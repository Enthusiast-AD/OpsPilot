import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { ProgressBar } from './ProgressBar';
import { PressableScale } from './PressableScale';
import { StatusPill } from './StatusPill';
import { colorForRole, FONT, palette, radius, shadow, spacing } from '@/theme';
import type { LocalTask } from '@/types';
import { formatRelativeTime } from '@/utils/format';
import { TASK_STATUS_LABEL, TASK_STATUS_ROLE } from '@/utils/taskStatus';

interface TaskCardProps {
  task: LocalTask;
  onPress: () => void;
  index?: number;
}

export function TaskCard({ task, onPress }: TaskCardProps) {
  const done = task.checkListItems.filter((item) => item.isCompleted).length;
  const total = task.checkListItems.length;
  const progress = total > 0 ? done / total : task.status === 'COMPLETED' ? 1 : 0;
  const role = TASK_STATUS_ROLE[task.status];
  const color = colorForRole(role);

  return (
    <PressableScale onPress={onPress} style={styles.card}>
      <View style={[styles.accent, { backgroundColor: color }]} />
      <View style={styles.body}>
        <View style={styles.topRow}>
          <StatusPill label={TASK_STATUS_LABEL[task.status]} role={role} />
          {task.hasLocalChanges ? (
            <View style={styles.dirty}>
              <Ionicons name="cloud-upload-outline" size={12} color={palette.accent} />
              <Text style={styles.dirtyText}>pending</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.title} numberOfLines={2}>
          {task.title}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {task.description}
        </Text>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={13} color={palette.textMuted} />
            <Text style={styles.metaText}>{formatRelativeTime(task.updatedAt)}</Text>
          </View>
          {total > 0 ? (
            <Text style={styles.progressLabel}>
              <Text style={[styles.progressLabel, { color }]}>{done}</Text>
              <Text style={styles.progressDim}>/{total}</Text> checklist
            </Text>
          ) : null}
        </View>

        {total > 0 ? <ProgressBar value={progress} color={color} /> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden',
    ...shadow.card,
  },
  accent: {
    width: 3.5,
    alignSelf: 'stretch',
  },
  body: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dirty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dirtyText: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 10.5,
    color: palette.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: FONT.displayMedium,
    fontSize: 16.5,
    lineHeight: 21,
    color: palette.textPrimary,
    letterSpacing: -0.2,
  },
  description: {
    fontFamily: FONT.body,
    fontSize: 13,
    lineHeight: 18,
    color: palette.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.textMuted,
  },
  progressLabel: {
    fontFamily: FONT.monoBold,
    fontSize: 12,
    color: palette.textSecondary,
  },
  progressDim: {
    color: palette.textMuted,
  },
});
