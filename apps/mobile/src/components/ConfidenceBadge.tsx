import { StyleSheet, Text, View } from 'react-native';
import { colorForRole, FONT, palette, radius, spacing, type ColorRole } from '@/theme';

interface ConfidenceBadgeProps {
  confidence: number;
  showLabel?: boolean;
}

function roleFor(confidence: number): ColorRole {
  if (confidence >= 0.8) return 'success';
  if (confidence >= 0.5) return 'accent';
  return 'danger';
}

export function ConfidenceBadge({ confidence, showLabel = true }: ConfidenceBadgeProps) {
  const role = roleFor(confidence);
  const color = colorForRole(role);
  const pct = Math.round(confidence * 100);

  return (
    <View style={styles.wrap}>
      <View style={styles.meter}>
        <View
          style={[
            styles.meterFill,
            { width: `${Math.min(100, Math.max(6, pct))}%`, backgroundColor: color },
          ]}
        />
      </View>
      <Text style={[styles.value, { color }]}>{pct}%</Text>
      {showLabel ? (
        <Text style={styles.label}>grounded in {confidence >= 0.5 ? 'source docs' : 'manual check needed'}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    alignSelf: 'flex-start',
  },
  meter: {
    width: 34,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.border,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 2,
  },
  value: {
    fontFamily: FONT.monoBold,
    fontSize: 11.5,
  },
  label: {
    fontFamily: FONT.bodyMedium,
    fontSize: 11,
    color: palette.textMuted,
  },
});
