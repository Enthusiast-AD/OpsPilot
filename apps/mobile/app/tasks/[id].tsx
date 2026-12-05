import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AttachmentTile } from '@/components/AttachmentTile';
import { Button } from '@/components/Button';
import { ChecklistRow } from '@/components/ChecklistRow';
import { EmptyState } from '@/components/EmptyState';
import { PressableScale } from '@/components/PressableScale';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusPill } from '@/components/StatusPill';
import { useTask, useTaskConflict } from '@/hooks/useTasks';
import { attachmentRepository } from '@/repositories/attachmentRepository';
import { taskRepository } from '@/repositories/taskRepository';
import { compressPhoto, storeFile } from '@/services/mediaService';
import { syncEngine } from '@/services/syncEngine';
import { useAuthStore } from '@/state/authStore';
import { colorForRole, FONT, palette, radius, spacing } from '@/theme';
import { formatDay, formatRelativeTime } from '@/utils/format';
import { TASK_STATUS_LABEL, TASK_STATUS_ROLE } from '@/utils/taskStatus';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const [addOpen, setAddOpen] = useState(false);

  const { data: task } = useTask(id ?? '');
  const conflict = useTaskConflict(task ? [task.id, ...task.checkListItems.map((c) => c.id)] : []);

  if (!task) {
    return (
      <Screen>
        <ScreenHeader title="Task" back />
        <EmptyState icon="cube-outline" title="Task not found" message="It may have been removed from your device." />
      </Screen>
    );
  }
  const t = task;

  const done = task.checkListItems.filter((c) => c.isCompleted).length;
  const total = task.checkListItems.length;
  const progress = total > 0 ? done / total : task.status === 'COMPLETED' ? 1 : 0;
  const role = TASK_STATUS_ROLE[task.status];
  const color = colorForRole(role);
  const assignedToMe = user?.id === task.userId;

  async function addFromCamera() {
    setAddOpen(false);
    router.push(`/camera?taskId=${t.id}`);
  }

  async function addFromLibrary() {
    setAddOpen(false);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    try {
      const media = await compressPhoto(asset.uri);
      await attachmentRepository.addPending({ taskId: t.id, ...media });
      syncEngine.scheduleSync();
    } catch {
      Alert.alert('Could not add photo', 'The selected image could not be processed.');
    }
  }

  async function addFromFile() {
    setAddOpen(false);
    try {
      const result = await File.pickFileAsync({ mimeTypes: ['application/pdf'] });
      if (result.canceled) return;
      const file = Array.isArray(result.result) ? result.result[0] : result.result;
      if (!file) return;
      const media = await storeFile(file.uri, file.name, 'application/pdf');
      await attachmentRepository.addPending({ taskId: t.id, ...media });
      syncEngine.scheduleSync();
    } catch {
      Alert.alert('Could not attach file', 'The selected file could not be added.');
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title="Task"
        back
        right={
          <StatusPill label={TASK_STATUS_LABEL[task.status]} role={role} />
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {conflict ? (
          <PressableScale
            onPress={() => router.push('/sync')}
            style={styles.conflictBanner}
            scaleTo={0.99}
          >
            <Ionicons name="git-compare-outline" size={18} color={palette.danger} />
            <Text style={styles.conflictText}>
              This task changed on the web while you were offline. Review it in Sync.
            </Text>
            <Ionicons name="chevron-forward" size={16} color={palette.danger} />
          </PressableScale>
        ) : null}

        {task.hasLocalChanges ? (
          <View style={styles.localBanner}>
            <Ionicons name="cloud-upload-outline" size={16} color={palette.accent} />
            <Text style={styles.localText}>Local changes waiting to sync</Text>
          </View>
        ) : null}

        <View style={styles.overview}>
          <Text style={styles.taskTitle}>{task.title}</Text>
          <Text style={styles.taskDescription}>{task.description}</Text>

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Assigned</Text>
              <Text style={styles.metaValue}>
                {assignedToMe ? 'You' : 'Team member'}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Created</Text>
              <Text style={styles.metaValue}>{formatDay(task.createdAt)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Updated</Text>
              <Text style={styles.metaValue}>{formatRelativeTime(task.updatedAt)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Version</Text>
              <Text style={styles.metaValue}>v{task.version}</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Checklist</Text>
            {total > 0 ? (
              <Text style={styles.sectionMeta}>
                <Text style={{ color }}>{done}</Text>
                <Text style={styles.sectionMetaDim}>/{total} done</Text>
              </Text>
            ) : null}
          </View>
          {total > 0 ? (
            <ProgressBar value={progress} color={color} />
          ) : null}

          <View style={styles.checklist}>
            {task.checkListItems.length === 0 ? (
              <Text style={styles.noItems}>No checklist items for this task.</Text>
            ) : (
              task.checkListItems.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  disabled={task.status === 'COMPLETED'}
                  onToggle={() => {
                  void taskRepository.toggleChecklistItem(task.id, item.id);
                  syncEngine.scheduleSync();
                }}
                />
              ))
            )}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Evidence</Text>
            <Text style={styles.sectionMeta}>
              {task.attachments.length} attachment{task.attachments.length === 1 ? '' : 's'}
            </Text>
          </View>

          {task.attachments.length > 0 ? (
            <View style={styles.attachments}>
              {task.attachments.map((attachment) => (
                <AttachmentTile key={attachment.id} attachment={attachment} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon="camera-outline"
              title="No evidence yet"
              message="Capture a photo or attach a document to record what you see on site."
            />
          )}

          <Button
            title="Add evidence"
            onPress={() => setAddOpen(true)}
            variant="secondary"
            icon="add"
            fullWidth
          />
        </View>
      </ScrollView>

      {task.status !== 'COMPLETED' && task.status !== 'ESCALATED' ? (
        <View style={styles.bottomBar}>
          <Button
            title="Mark complete"
            variant="success"
            icon="checkmark"
            style={styles.bottomButton}
            onPress={() => {
              void taskRepository.setStatus(task.id, 'COMPLETED');
              syncEngine.scheduleSync();
            }}
          />
          <Button
            title="Escalate"
            variant="danger"
            icon="flag"
            style={styles.bottomButton}
            onPress={() => router.push(`/modal/escalate?taskId=${task.id}`)}
          />
        </View>
      ) : null}

      <Modal
        visible={addOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddOpen(false)}
      >
        <PressableScale style={styles.scrim} onPress={() => setAddOpen(false)} scaleTo={1}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Add evidence</Text>
            <Text style={styles.sheetSubtitle}>Stored locally, uploaded when back in coverage.</Text>
            <Button title="Take a photo" onPress={() => void addFromCamera()} icon="camera" fullWidth />
            <Button title="Choose from library" onPress={() => void addFromLibrary()} variant="secondary" icon="images" fullWidth />
            <Button title="Attach a PDF" onPress={() => void addFromFile()} variant="secondary" icon="document-text" fullWidth />
            <Button title="Cancel" onPress={() => setAddOpen(false)} variant="ghost" fullWidth />
          </View>
        </PressableScale>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  conflictBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.dangerDimBg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 90, 95, 0.3)',
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  conflictText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: palette.danger,
  },
  localBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.accentDimBg,
    borderRadius: radius.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  localText: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    color: palette.accent,
  },
  overview: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  taskTitle: {
    fontFamily: FONT.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: palette.textPrimary,
  },
  taskDescription: {
    fontFamily: FONT.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: palette.textSecondary,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  metaItem: {
    flexBasis: '45%',
    flexGrow: 1,
    gap: 2,
  },
  metaLabel: {
    fontFamily: FONT.bodyMedium,
    fontSize: 11,
    color: palette.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaValue: {
    fontFamily: FONT.mono,
    fontSize: 13,
    color: palette.textPrimary,
  },
  section: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 17,
    color: palette.textPrimary,
    letterSpacing: -0.2,
  },
  sectionMeta: {
    fontFamily: FONT.monoBold,
    fontSize: 12,
    color: palette.textSecondary,
  },
  sectionMetaDim: {
    color: palette.textMuted,
  },
  checklist: {
    gap: spacing.sm,
  },
  noItems: {
    fontFamily: FONT.body,
    fontSize: 13.5,
    color: palette.textMuted,
    paddingVertical: spacing.md,
  },
  attachments: {
    gap: spacing.sm,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: palette.bgSunken,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  bottomButton: {
    flex: 1,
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
  },
  sheetTitle: {
    fontFamily: FONT.displayMedium,
    fontSize: 18,
    color: palette.textPrimary,
  },
  sheetSubtitle: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textMuted,
    marginTop: -spacing.sm,
    marginBottom: spacing.sm,
  },
});
