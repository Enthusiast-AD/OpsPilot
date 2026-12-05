import { Ionicons } from '@expo/vector-icons';
import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { PressableScale } from './PressableScale';
import { FONT, palette, spacing } from '@/theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  back?: boolean;
  backTo?: string;
  right?: ReactNode;
  monoTitle?: boolean;
}

export function ScreenHeader({ title, subtitle, back, backTo, right, monoTitle }: ScreenHeaderProps) {
  return (
    <View style={styles.row}>
      {back ? (
        <PressableScale onPress={() => (backTo ? router.replace(backTo) : router.back())} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={palette.textPrimary} />
        </PressableScale>
      ) : null}

      <View style={styles.titles}>
        <Text style={[styles.title, monoTitle && styles.mono]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
    backgroundColor: palette.bg,
  },
  back: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginRight: spacing.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  titles: {
    flex: 1,
  },
  title: {
    fontFamily: FONT.displayMedium,
    fontSize: 19,
    color: palette.textPrimary,
    letterSpacing: -0.3,
  },
  mono: {
    fontFamily: FONT.monoBold,
    fontSize: 17,
    letterSpacing: 0,
  },
  subtitle: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textMuted,
    marginTop: 1,
  },
  right: {
    marginLeft: spacing.md,
  },
});
