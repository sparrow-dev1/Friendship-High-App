import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface SummaryCardProps {
  title: string;
  value: string;
  subtitle?: string;
  wide?: boolean;
  style?: ViewStyle;
}

/**
 * Clean minimalist metric card used on HomeScreen's 2-up top grid and wide middle card.
 */
export function SummaryCard({ title, value, subtitle, wide = false, style }: SummaryCardProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.card,
        wide ? styles.wideCard : styles.squareCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      <Text style={[TYPOGRAPHY.caption, styles.title, { color: colors.textSecondary }]} numberOfLines={1}>
        {title}
      </Text>
      <Text
        style={[
          wide ? styles.wideValue : TYPOGRAPHY.metricValue,
          { color: colors.textPrimary },
        ]}
        numberOfLines={wide ? 3 : 2}
      >
        {value}
      </Text>
      {subtitle ? (
        <Text
          style={[TYPOGRAPHY.body, styles.subtitle, { color: colors.textSecondary }]}
          numberOfLines={wide ? 4 : 2}
        >
          {subtitle}
        </Text>
      ) : null}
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
  squareCard: {
    flex: 1,
    minHeight: 132,
  },
  wideCard: {
    width: '100%',
    minHeight: 148,
    gap: SPACING.sm,
  },
  title: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  wideValue: {
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 24,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
});
