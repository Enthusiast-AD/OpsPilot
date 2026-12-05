import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { ChatBubble } from '@/components/ChatBubble';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { EmptyState } from '@/components/EmptyState';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { StatusPill } from '@/components/StatusPill';
import { SyncSpinner } from '@/components/SyncSpinner';
import { useChats } from '@/hooks/useChats';
import { useTasks } from '@/hooks/useTasks';
import { chatRepository } from '@/repositories/chatRepository';
import { ApiClientError, NetworkError, apiClient } from '@/services/apiClient';
import { useNetworkStore } from '@/state/networkStore';
import { FONT, palette, radius, spacing } from '@/theme';
import { formatClock } from '@/utils/format';

interface PendingItem {
  id: string;
  kind: 'user' | 'assistant';
  text: string;
}

export default function CopilotScreen() {
  const isOnline = useNetworkStore((s) => s.isOnline);
  const { data: cachedChats } = useChats();
  const { data: tasks } = useTasks();
  const listRef = useRef<FlatList>(null);

  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastAiId, setLastAiId] = useState<string | null>(null);
  const [lowConfidence, setLowConfidence] = useState(false);
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);

  useEffect(() => {
    if (!isOnline) return;
    void apiClient
      .getChatHistory()
      .then((history) => chatRepository.upsertMany(history))
      .catch(() => {});
  }, [isOnline]);

  useEffect(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, [cachedChats, pending, typing]);

  const activeTasks = (tasks ?? []).filter((t) => t.status !== 'COMPLETED');

  async function handleSend() {
    const question = input.trim();
    if (!question || typing || !isOnline) return;
    setInput('');
    setError(null);
    const optimisticId = `q-${Date.now()}`;
    setPending((p) => [...p, { id: optimisticId, kind: 'user', text: question }]);
    setTyping(true);
    setLowConfidence(false);

    try {
      const res = await apiClient.askCopilot(question);
      const chat = {
        id: res.id,
        question,
        answer: res.answer,
        confidence: res.confidence,
        createdAt: new Date().toISOString(),
      };
      await chatRepository.add(chat);
      setPending((p) => p.filter((item) => item.id !== optimisticId));
      setLastAiId(res.id);
      setLowConfidence(res.confidence < 0.5);
    } catch (err) {
      if (err instanceof NetworkError) {
        setError('Connection lost while asking. Retry once you have a signal.');
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('The Copilot could not answer right now.');
      }
    } finally {
      setTyping(false);
    }
  }

  function renderItem({ item }: { item: PendingItem }) {
    if (item.kind === 'user') {
      return <ChatBubble text={item.text} kind="user" />;
    }
    return <ChatBubble text={item.text} kind="assistant" />;
  }

  return (
    <Screen>
      <ConnectivityBanner />
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Copilot</Text>
          <Text style={styles.subtitle}>Operational Q&A, grounded in your manuals</Text>
        </View>
        <StatusPill label={isOnline ? 'Live' : 'Offline'} role={isOnline ? 'success' : 'accent'} />
      </View>

      <FlatList
        ref={listRef}
        data={pending}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={
          cachedChats && cachedChats.length > 0 ? (
            <View style={styles.history}>
              {cachedChats.map((chat) => (
                <View key={chat.id}>
                  <ChatBubble text={chat.question} kind="user" time={formatClock(chat.createdAt)} />
                  <ChatBubble
                    text={chat.answer}
                    kind="assistant"
                    confidence={chat.confidence}
                    time={formatClock(chat.createdAt)}
                  />
                </View>
              ))}
            </View>
          ) : null
        }
        ListEmptyComponent={
          (!cachedChats || cachedChats.length === 0) && pending.length === 0 ? (
            <EmptyState
              icon="sparkles-outline"
              title="Ask anything about the job"
              message="e.g. What is the safe lockout procedure for the conveyor line?"
            />
          ) : null
        }
        ListFooterComponent={
          typing ? (
            <View style={styles.typingRow}>
              <View style={[styles.avatar, styles.typingAvatar]}>
                <Text style={styles.avatarText}>P</Text>
              </View>
              <View style={styles.typingBubble}>
                <SyncSpinner color={palette.textMuted} size={12} />
                <Text style={styles.typingText}>Searching the manuals...</Text>
              </View>
            </View>
          ) : null
        }
        contentContainerStyle={styles.thread}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      {lowConfidence && lastAiId ? (
        <PressableScale
          onPress={() => setTaskPickerOpen(true)}
          style={styles.unsureBanner}
          scaleTo={0.99}
        >
          <Ionicons name="help-circle-outline" size={18} color={palette.danger} />
          <Text style={styles.unsureText}>AI is unsure about its answer. Escalate this question?</Text>
          <Ionicons name="chevron-forward" size={16} color={palette.danger} />
        </PressableScale>
      ) : null}

      {error ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={15} color={palette.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.inputBar}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={isOnline ? 'Ask about procedures, tools, safety...' : 'Copilot needs a connection to answer'}
          placeholderTextColor={palette.textMuted}
          editable={isOnline}
          style={[styles.input, !isOnline && styles.inputDisabled]}
          multiline
          maxLength={2000}
        />
        <PressableScale
          onPress={() => void handleSend()}
          disabled={!isOnline || !input.trim() || typing}
          scaleTo={0.9}
          style={[styles.send, !(isOnline && input.trim()) && styles.sendDisabled]}
        >
          <Ionicons name="arrow-up" size={20} color={isOnline && input.trim() ? palette.textOnAccent : palette.textMuted} />
        </PressableScale>
      </View>

      <Modal
        visible={taskPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTaskPickerOpen(false)}
      >
        <PressableScale style={styles.scrim} onPress={() => setTaskPickerOpen(false)} scaleTo={1}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Escalate to a supervisor</Text>
            <Text style={styles.sheetSubtitle}>Choose the task this question belongs to.</Text>
            {activeTasks.length === 0 ? (
              <Text style={styles.sheetEmpty}>You have no active tasks to attach this to.</Text>
            ) : (
              activeTasks.map((task) => (
                <PressableScale
                  key={task.id}
                  scaleTo={0.98}
                  style={styles.taskOption}
                  onPress={() => {
                    setTaskPickerOpen(false);
                    router.push(
                      lastAiId
                        ? `/modal/escalate?taskId=${task.id}&aiChatId=${lastAiId}`
                        : `/modal/escalate?taskId=${task.id}`,
                    );
                  }}
                >
                  <Ionicons name="clipboard-outline" size={16} color={palette.textSecondary} />
                  <Text style={styles.taskOptionText} numberOfLines={1}>
                    {task.title}
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={palette.textMuted} />
                </PressableScale>
              ))
            )}
            <Button title="Cancel" onPress={() => setTaskPickerOpen(false)} variant="ghost" fullWidth />
          </View>
        </PressableScale>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  thread: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexGrow: 1,
  },
  history: {
    gap: 0,
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accentDimBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 178, 36, 0.3)',
  },
  avatarText: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    color: palette.accent,
  },
  typingAvatar: {
    alignSelf: 'flex-start',
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surfaceElevated,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  typingText: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    color: palette.textMuted,
  },
  unsureBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.dangerDimBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 90, 95, 0.3)',
    borderRadius: radius.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  unsureText: {
    flex: 1,
    fontFamily: FONT.bodySemiBold,
    fontSize: 13,
    color: palette.danger,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: palette.dangerDimBg,
    borderRadius: radius.md,
  },
  errorText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 12,
    color: palette.danger,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: palette.bgSunken,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    color: palette.textPrimary,
    fontFamily: FONT.body,
    fontSize: 15,
  },
  inputDisabled: {
    opacity: 0.5,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    backgroundColor: palette.border,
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
  sheetEmpty: {
    fontFamily: FONT.body,
    fontSize: 13,
    color: palette.textSecondary,
  },
  taskOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: spacing.md,
  },
  taskOptionText: {
    flex: 1,
    fontFamily: FONT.bodyMedium,
    fontSize: 13.5,
    color: palette.textPrimary,
  },
});
