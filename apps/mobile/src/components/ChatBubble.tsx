import { StyleSheet, Text, View } from 'react-native';
import { ConfidenceBadge } from './ConfidenceBadge';
import { FONT, palette, radius, spacing } from '@/theme';

interface ChatBubbleProps {
  text: string;
  kind: 'user' | 'assistant';
  confidence?: number;
  time?: string;
}

export function ChatBubble({ text, kind, confidence, time }: ChatBubbleProps) {
  const isUser = kind === 'user';

  return (
    <View style={[styles.row, isUser ? styles.rowRight : styles.rowLeft]}>
      {!isUser ? (
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>P</Text>
        </View>
      ) : null}
      <View style={styles.col}>
        <View
          style={[
            styles.bubble,
            isUser
              ? styles.userBubble
              : styles.assistantBubble,
          ]}
        >
          <Text style={[styles.text, isUser && styles.userText]}>{text}</Text>
        </View>
        <View style={[styles.meta, isUser ? styles.metaRight : styles.metaLeft]}>
          {typeof confidence === 'number' ? <ConfidenceBadge confidence={confidence} /> : null}
          {time ? <Text style={styles.time}>{time}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  rowRight: {
    justifyContent: 'flex-end',
  },
  rowLeft: {
    justifyContent: 'flex-start',
  },
  col: {
    maxWidth: '82%',
    alignItems: 'flex-start',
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
    marginTop: 2,
  },
  avatarText: {
    fontFamily: FONT.monoBold,
    fontSize: 13,
    color: palette.accent,
  },
  bubble: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  userBubble: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
    borderBottomRightRadius: 4,
    alignSelf: 'flex-end',
  },
  assistantBubble: {
    backgroundColor: palette.surfaceElevated,
    borderColor: palette.border,
    borderBottomLeftRadius: 4,
  },
  text: {
    fontFamily: FONT.body,
    fontSize: 15,
    lineHeight: 21.5,
    color: palette.textPrimary,
  },
  userText: {
    color: palette.textOnAccent,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 5,
    paddingHorizontal: 4,
  },
  metaRight: {
    alignSelf: 'flex-end',
  },
  metaLeft: {
    alignSelf: 'flex-start',
  },
  time: {
    fontFamily: FONT.body,
    fontSize: 11,
    color: palette.textMuted,
  },
});
