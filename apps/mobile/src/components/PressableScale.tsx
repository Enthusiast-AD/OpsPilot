import { type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableScaleProps extends PressableProps {
  children: ReactNode;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pressable with instant scale feedback (~96%) so every interaction feels
 * acknowledged. Press is fast (110ms), release slightly slower (160ms), both
 * ease-out - the button "listens" without feeling laggy.
 */
export function PressableScale({
  children,
  scaleTo = 0.96,
  style,
  onPressIn,
  onPressOut,
  ...props
}: PressableScaleProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...props}
      style={[animatedStyle, style]}
      onPressIn={(event) => {
        scale.value = withTiming(scaleTo, { duration: 110, easing: Easing.out(Easing.cubic) });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
        onPressOut?.(event);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
