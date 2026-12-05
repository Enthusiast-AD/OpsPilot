import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { PressableScale } from './PressableScale';
import { FONT, palette, radius, spacing } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
  fullWidth?: boolean;
}

const VARIANT_STYLE: Record<ButtonVariant, { bg: string; border: string; fg: string }> = {
  primary: { bg: palette.accent, border: palette.accent, fg: palette.textOnAccent },
  secondary: { bg: palette.surfaceElevated, border: palette.borderStrong, fg: palette.textPrimary },
  danger: { bg: palette.dangerDimBg, border: 'rgba(255, 90, 95, 0.35)', fg: palette.danger },
  success: { bg: palette.successDimBg, border: 'rgba(62, 220, 136, 0.35)', fg: palette.success },
  ghost: { bg: 'transparent', border: 'transparent', fg: palette.textSecondary },
};

const SIZE_STYLE: Record<ButtonSize, { height: number; fontSize: number; radius: number }> = {
  sm: { height: 34, fontSize: 13, radius: radius.md },
  md: { height: 46, fontSize: 15, radius: radius.lg },
  lg: { height: 54, fontSize: 16, radius: radius.lg },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  style,
  fullWidth = false,
}: ButtonProps) {
  const theme = VARIANT_STYLE[variant];
  const dims = SIZE_STYLE[size];

  return (
    <PressableScale
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.base,
        {
          height: dims.height,
          borderRadius: dims.radius,
          backgroundColor: theme.bg,
          borderColor: theme.border,
          width: fullWidth ? '100%' : undefined,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator size="small" color={theme.fg} />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={dims.fontSize + 2} color={theme.fg} style={styles.icon} /> : null}
            <Text style={[styles.label, { color: theme.fg, fontSize: dims.fontSize }]}>{title}</Text>
          </>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: spacing.sm,
  },
  label: {
    fontFamily: FONT.bodySemiBold,
    letterSpacing: 0.1,
  },
});
