import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';

export const PROGRESS_HIGH_COLOR = '#16A34A';
export const PROGRESS_LOW_COLOR = '#EA580C';

interface ProgressRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
}

/**
 * Pure React Native circular progress ring using clipped half-circle arcs (no SVG/chart libs).
 */
export function ProgressRing({
  percentage,
  size = 76,
  strokeWidth = 8,
}: ProgressRingProps) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const activeColor = clamped >= 70 ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;
  const half = size / 2;

  const rightAngle = clamped <= 50 ? (clamped / 50) * 180 : 180;
  const leftAngle = clamped > 50 ? ((clamped - 50) / 50) * 180 : 0;

  return (
    <View style={[styles.root, { width: size, height: size }]}>
      {/* Background track ring */}
      <View
        style={[
          styles.track,
          {
            width: size,
            height: size,
            borderRadius: half,
            borderWidth: strokeWidth,
            borderColor: colors.border,
          },
        ]}
      />

      {/* Right half arc (0% - 50%) */}
      <View style={[styles.halfClip, { left: half, width: half, height: size }]}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: half,
            borderWidth: strokeWidth,
            borderColor: 'transparent',
            borderTopColor: clamped > 0 ? activeColor : 'transparent',
            borderRightColor: clamped > 0 ? activeColor : 'transparent',
            position: 'absolute',
            left: -half,
            transform: [{ rotate: `${-135 + rightAngle}deg` }],
          }}
        />
      </View>

      {/* Left half arc (50% - 100%) */}
      {clamped > 50 ? (
        <View style={[styles.halfClip, { left: 0, width: half, height: size }]}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: half,
              borderWidth: strokeWidth,
              borderColor: 'transparent',
              borderBottomColor: activeColor,
              borderLeftColor: activeColor,
              position: 'absolute',
              left: 0,
              transform: [{ rotate: `${-135 + leftAngle}deg` }],
            }}
          />
        </View>
      ) : null}

      {/* Inner cutout & percentage label */}
      <View
        style={[
          styles.center,
          {
            width: size - strokeWidth * 2,
            height: size - strokeWidth * 2,
            borderRadius: (size - strokeWidth * 2) / 2,
            backgroundColor: colors.card,
          },
        ]}
      >
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, fontWeight: '700' }]}>
          {clamped}%
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  track: {
    position: 'absolute',
  },
  halfClip: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
