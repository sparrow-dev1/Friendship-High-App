import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

/**
 * Displays exact backend error message with a single Retry action.
 */
export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.errorBg,
          borderColor: colors.error,
        },
      ]}
    >
      <View style={styles.row}>
        <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
        <Text style={[TYPOGRAPHY.body, styles.message, { color: colors.textPrimary }]}>
          {message}
        </Text>
      </View>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={[
            styles.retryButton,
            {
              backgroundColor: colors.primaryButtonBg,
            },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  message: {
    flex: 1,
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.sm,
  },
});
