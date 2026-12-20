import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING } from '../theme/tokens';

interface SkeletonCardProps {
  height?: number;
  style?: ViewStyle;
}

/**
 * Built-in Animated opacity pulse placeholder (no bare spinners).
 */
export function SkeletonCard({ height = 132, style }: SkeletonCardProps) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          height,
          opacity,
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      <View style={[styles.barShort, { backgroundColor: colors.skeleton }]} />
      <View style={[styles.barWide, { backgroundColor: colors.skeleton }]} />
      <View style={[styles.barMedium, { backgroundColor: colors.skeleton }]} />
    </Animated.View>
  );
}

/**
 * Skeleton shaped exactly like the HomeScreen wireframe:
 * 2 equal side-by-side top cards + 1 full-width card underneath.
 */
export function HomeWireframeSkeleton() {
  return (
    <View style={styles.wireframeContainer}>
      <View style={styles.row}>
        <SkeletonCard height={132} style={styles.half} />
        <SkeletonCard height={132} style={styles.half} />
      </View>
      <SkeletonCard height={148} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    justifyContent: 'space-between',
  },
  barShort: {
    height: 10,
    width: '42%',
    borderRadius: RADII.sm,
  },
  barWide: {
    height: 24,
    width: '72%',
    borderRadius: RADII.sm,
  },
  barMedium: {
    height: 12,
    width: '58%',
    borderRadius: RADII.sm,
  },
  wireframeContainer: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  half: {
    flex: 1,
  },
});
