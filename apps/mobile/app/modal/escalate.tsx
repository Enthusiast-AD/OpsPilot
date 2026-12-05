import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { PressableScale } from '@/components/PressableScale';
import { StatusPill } from '@/components/StatusPill';
import { useTask } from '@/hooks/useTasks';
import { taskRepository } from '@/repositories/taskRepository';
import { syncEngine } from '@/services/syncEngine';
import { FONT, palette, radius, spacing } from '@/theme';
import { TASK_STATUS_ROLE } from '@/utils/taskStatus';

export default function EscalateModal() {
  const { taskId, aiChatId } = useLocalSearchParams<{ taskId: string; aiChatId?: string }>();
  const { data: task } = useTask(taskId ?? '');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!aiChatId) return;
    setReason((r) =>
      r.length > 0 ? r : 'Escalating a low-confidence Copilot response to a supervisor.',
    );
  }, [aiChatId]);

  const canSubmit = !submitting && reason.trim().length > 0;

  async function handleEscalate() {
    if (!taskId || !canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await taskRepository.escalate(taskId, {
        reason: reason.trim(),
        aiChatId,
      });
      syncEngine.scheduleSync();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not escalate the task.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.root}>
      <PressableScale onPress={() => router.back()} style={styles.scrim} scaleTo={1}>
        <View />
      </PressableScale>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.headerRow}>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>Escalate task</Text>
              <Text style={styles.subtitle}>Flag this task to your supervisor.</Text>
            </View>
            {task ? (
              <StatusPill label={task.status} role={TASK_STATUS_ROLE[task.status]} />
            ) : null}
          </View>

          {task ? (
            <View style={styles.taskCard}>
              <Ionicons name="clipboard-outline" size={18} color={palette.textSecondary} />
              <View style={styles.taskInfo}>
                <Text style={styles.taskTitle} numberOfLines={2}>
                  {task.title}
                </Text>
                <Text style={styles.taskHint}>
                  The task will flip to ESCALATED and queue for sync.
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={styles.label}>Reason for escalation</Text>
          <TextInput
            value={reason}
            onChangeText={(t) => {
              setReason(t);
              setError(null);
            }}
            placeholder="Describe the blocker the supervisor should know about..."
            placeholderTextColor={palette.textMuted}
            multiline
            style={styles.input}
            maxLength={1000}
          />
          {aiChatId ? (
            <View style={styles.aiHint}>
              <Ionicons name="sparkles" size={14} color={palette.accent} />
              <Text style={styles.aiHintText}>
                Attaching the low-confidence Copilot session for supervisor review.
              </Text>
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            title="Send escalation"
            onPress={() => void handleEscalate()}
            variant="danger"
            icon="flag"
            disabled={!canSubmit}
            loading={submitting}
            size="lg"
            fullWidth
          />
          <Button title="Cancel" onPress={() => router.back()} variant="ghost" fullWidth />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.scrim,
  },
  sheet: {
    backgroundColor: palette.overlayStrong,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleWrap: {
    flex: 1,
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
    color: palette.textSecondary,
    marginTop: 2,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.md + 2,
  },
  taskInfo: {
    flex: 1,
    gap: 2,
  },
  taskTitle: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 14,
    color: palette.textPrimary,
  },
  taskHint: {
    fontFamily: FONT.body,
    fontSize: 11.5,
    color: palette.textMuted,
  },
  label: {
    fontFamily: FONT.bodyMedium,
    fontSize: 13,
    color: palette.textSecondary,
  },
  input: {
    minHeight: 96,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    padding: spacing.lg,
    color: palette.textPrimary,
    fontFamily: FONT.body,
    fontSize: 14.5,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  aiHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.accentDimBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  aiHintText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.accent,
  },
  error: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    color: palette.danger,
  },
});
