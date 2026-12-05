import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { bgForRole, colorForRole, FONT, radius, spacing, type ColorRole } from '@/theme';

interface StatusPillProps {
  label: string;
  role: ColorRole;
  dot?: boolean;
  style?: ViewStyle;
  uppercase?: boolean;
}

export function StatusPill({ label, role, dot = true, style, uppercase = true }: StatusPillProps) {
  const fg = colorForRole(role);
  return (
    <View style={[styles.pill, { backgroundColor: bgForRole(role) }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: fg }]} /> : null}
      <Text style={[styles.label, { color: fg }, uppercase && styles.uppercase]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginRight: 5,
  },
  label: {
    fontFamily: FONT.bodySemiBold,
    fontSize: 11.5,
    letterSpacing: 0.2,
  },
  uppercase: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
});
