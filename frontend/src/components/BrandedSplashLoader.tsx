import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

/**
 * Stylish branded loading screen displaying the Friendship High School crest,
 * motto, and a smooth animated progress indicator.
 */
export function BrandedSplashLoader() {
  const { colors, isDark } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const pulseAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [fadeAnim, scaleAnim, pulseAnim]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <View
          style={[
            styles.crestRing,
            {
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? '#27272A' : '#E5E7EB',
            },
          ]}
        >
          <Image
            source={require('../../assets/fhs-crest.jpg')}
            style={styles.crest}
            resizeMode="contain"
          />
        </View>

        <Text style={[TYPOGRAPHY.pageTitle, styles.title, { color: colors.textPrimary }]}>
          Friendship High School
        </Text>
        <Text style={[TYPOGRAPHY.caption, styles.motto, { color: colors.textSecondary }]}>
          EDUCATE · INSPIRE · INNOVATE
        </Text>

        <View
          style={[
            styles.progressTrack,
            { backgroundColor: isDark ? '#27272A' : '#E5E7EB' },
          ]}
        >
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.primaryColor,
                opacity: pulseAnim,
              },
            ]}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  content: {
    alignItems: 'center',
    gap: SPACING.sm,
    maxWidth: 320,
    width: '100%',
  },
  crestRing: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
    marginBottom: SPACING.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  crest: {
    width: 96,
    height: 96,
    borderRadius: 12,
  },
  title: {
    textAlign: 'center',
  },
  motto: {
    letterSpacing: 1.4,
    fontWeight: '600',
    textAlign: 'center',
  },
  progressTrack: {
    width: 140,
    height: 4,
    borderRadius: RADII.full,
    overflow: 'hidden',
    marginTop: SPACING.md,
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: RADII.full,
  },
});
