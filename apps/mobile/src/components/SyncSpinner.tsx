import { StyleSheet, View } from 'react-native';
import { useEffect } from 'react';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

interface SyncSpinnerProps {
  color?: string;
  size?: number;
}

/** A crisp rotating arc - communicates "working" without a heavy native spinner. */
export function SyncSpinner({ color = '#FFB224', size = 12 }: SyncSpinnerProps) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1);
    return () => cancelAnimation(rotation);
  }, [rotation]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View style={[styles.spinner, { width: size, height: size }, animatedStyle]}>
      <View
        style={[styles.arc, { width: size, height: size, borderTopColor: color, borderRightColor: color }]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  spinner: {
    borderRadius: 99,
  },
  arc: {
    borderRadius: 99,
    borderWidth: 1.6,
    borderColor: 'transparent',
    opacity: 0.95,
  },
});
