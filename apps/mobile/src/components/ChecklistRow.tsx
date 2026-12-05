import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { PressableScale } from './PressableScale';
import { FONT, palette, radius, spacing } from '@/theme';
import type { LocalChecklistItem } from '@/types';

interface ChecklistRowProps {
  item: LocalChecklistItem;
  onToggle: () => void;
  disabled?: boolean;
}

export function ChecklistRow({ item, onToggle, disabled = false }: ChecklistRowProps) {
  const progress = useSharedValue(item.isCompleted ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(item.isCompleted ? 1 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [item.isCompleted, progress]);

  const strikeStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
    opacity: 0.35 + progress.value * 0.65,
  }));

  const boxStyle = useAnimatedStyle(() => ({
    backgroundColor: item.isCompleted ? palette.accent : palette.surface,
    borderColor: item.isCompleted ? palette.accent : palette.borderStrong,
  }));

  const checkStyle = useAnimatedStyle(() => ({
    opacity: item.isCompleted ? 1 : 0,
    transform: [{ scale: item.isCompleted ? 1 : 0.5 }],
  }));

  return (
    <PressableScale
      onPress={() => {
        if (disabled) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onToggle();
      }}
      scaleTo={0.98}
      style={styles.row}
    >
      <Animated.View style={[styles.box, boxStyle]}>
        <Animated.View style={checkStyle}>
          <Ionicons name="checkmark" size={14} color={palette.textOnAccent} />
        </Animated.View>
      </Animated.View>

      <View style={styles.textWrap}>
        <Text
          style={[
            styles.text,
            { color: item.isCompleted ? palette.textMuted : palette.textPrimary },
          ]}
        >
          {item.content}
        </Text>
        {item.isCompleted ? (
          <Animated.View style={[styles.strike, strikeStyle]} />
        ) : null}
      </View>

      {item.hasLocalChanges ? (
        <Ionicons name="cloud-upload-outline" size={13} color={palette.accent} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    position: 'relative',
  },
  text: {
    fontFamily: FONT.body,
    fontSize: 15,
    lineHeight: 21,
  },
  strike: {
    position: 'absolute',
    left: 0,
    top: '50%',
    height: 1,
    backgroundColor: palette.textMuted,
  },
});
