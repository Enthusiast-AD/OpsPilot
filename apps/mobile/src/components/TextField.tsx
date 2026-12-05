import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { PressableScale } from './PressableScale';
import { FONT, palette, radius, spacing } from '@/theme';

interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  secureToggle?: boolean;
  hint?: string;
}

export function TextField({
  label,
  error,
  secureToggle = false,
  hint,
  style,
  ...props
}: TextFieldProps) {
  const [secure, setSecure] = useState(Boolean(props.secureTextEntry));

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          { borderColor: error ? palette.danger : palette.borderStrong },
        ]}
      >
        <TextInput
          {...props}
          secureTextEntry={secureToggle ? secure : props.secureTextEntry}
          placeholderTextColor={palette.textMuted}
          style={[styles.input, style]}
        />
        {secureToggle ? (
          <PressableScale
            onPress={() => setSecure((s) => !s)}
            style={styles.eye}
            hitSlop={8}
          >
            <Ionicons
              name={secure ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={palette.textMuted}
            />
          </PressableScale>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  label: {
    fontFamily: FONT.bodyMedium,
    fontSize: 13,
    color: palette.textSecondary,
    letterSpacing: 0.2,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderRadius: radius.lg,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  input: {
    flex: 1,
    color: palette.textPrimary,
    fontFamily: FONT.body,
    fontSize: 16,
    paddingVertical: spacing.md,
  },
  eye: {
    padding: spacing.xs,
  },
  error: {
    fontFamily: FONT.bodyMedium,
    fontSize: 12.5,
    color: palette.danger,
  },
  hint: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    color: palette.textMuted,
  },
});
