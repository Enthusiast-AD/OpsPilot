import { StyleSheet, Text, View } from 'react-native';
import { PressableScale } from './PressableScale';
import { FONT, palette, radius, spacing } from '@/theme';

interface ChipProps {
  label: string;
  active?: boolean;
  onPress: () => void;
  count?: number;
}

export function Chip({ label, active = false, onPress, count }: ChipProps) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.95}
      style={[
        styles.chip,
        active
          ? { backgroundColor: palette.surfaceElevated, borderColor: palette.borderStrong }
          : { backgroundColor: 'transparent', borderColor: palette.border },
      ]}
    >
      <Text style={[styles.label, { color: active ? palette.textPrimary : palette.textMuted }]}>
        {label}
      </Text>
      {typeof count === 'number' && count > 0 ? (
        <View
          style={[
            styles.count,
            { backgroundColor: active ? palette.accentDimBg : palette.pendingDimBg },
          ]}
        >
          <Text style={[styles.countText, { color: active ? palette.accent : palette.textMuted }]}>
            {count}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.lg,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  label: {
    fontFamily: FONT.bodyMedium,
    fontSize: 13.5,
  },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countText: {
    fontFamily: FONT.monoBold,
    fontSize: 11,
  },
});
