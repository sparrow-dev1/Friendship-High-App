import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface OfflineBannerProps {
  onRetry?: () => void;
}

/**
 * Non-intrusive offline indicator that keeps previously fetched data visible.
 */
export function OfflineBanner({ onRetry }: OfflineBannerProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors.warningBg,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.left}>
        <Ionicons name="cloud-offline-outline" size={16} color={colors.warningText} />
        <Text style={[TYPOGRAPHY.caption, { color: colors.warningText, flex: 1 }]}>
          You are offline. Showing last saved data.
        </Text>
      </View>
      {onRetry ? (
        <Pressable onPress={onRetry} hitSlop={8}>
          <Text style={[TYPOGRAPHY.caption, styles.retryText, { color: colors.warningText }]}>
            Retry
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.md,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  retryText: {
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
