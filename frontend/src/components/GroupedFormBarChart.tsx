import React, { useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FormProgressGroup } from '../api/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { PROGRESS_HIGH_COLOR, PROGRESS_LOW_COLOR } from './ProgressRing';

interface GroupedFormBarChartProps {
  groups: FormProgressGroup[];
}

const MAX_BAR_HEIGHT = 96;

/**
 * Formats long stream/class labels into compact single-line x-axis labels
 * so they never wrap vertically (e.g. "5 Commercials" -> "5 Com", "Lower 6 Sciences" -> "L6 Sci").
 */
function formatShortClassLabel(shortLabel: string, className: string, formLevel: number): string {
  const raw = (shortLabel || className || '').trim();
  if (!raw) return `F${formLevel}`;

  if (raw.length <= 4 && !raw.includes(' ')) {
    return raw;
  }

  const cleaned = raw
    .replace(/^(lower\s*6|upper\s*6|l6|u6|form\s*\d+|\d+)\s*/i, '')
    .trim();

  if (!cleaned) {
    return `F${formLevel}`;
  }

  const streamLower = cleaned.toLowerCase();
  if (streamLower.startsWith('comm')) return 'Com';
  if (streamLower.startsWith('sci')) return 'Sci';
  if (streamLower.startsWith('art')) return 'Arts';
  if (streamLower.startsWith('hum')) return 'Hum';
  if (streamLower.startsWith('tech')) return 'Tech';
  if (cleaned.length <= 3) return `${formLevel}${cleaned}`;
  return cleaned.slice(0, 4);
}

/**
 * Pure React Native grouped bar chart organized by Form (Form 1 .. Form 6)
 * with a live horizontal scroll tracking bar underneath the Forms.
 */
export function GroupedFormBarChart({ groups }: GroupedFormBarChartProps) {
  const { colors } = useTheme();
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [scrollX, setScrollX] = useState(0);

  if (groups.length === 0) {
    return (
      <Text style={[TYPOGRAPHY.caption, styles.emptyText, { color: colors.textSecondary }]}>
        No active classes found for the current term.
      </Text>
    );
  }

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrollX(e.nativeEvent.contentOffset.x);
  };

  const scrollable = contentWidth > viewportWidth + 2 && viewportWidth > 0;
  const thumbWidthPct = scrollable
    ? Math.max(18, Math.min(100, (viewportWidth / contentWidth) * 100))
    : 100;
  const maxScroll = Math.max(1, contentWidth - viewportWidth);
  const scrollRatio = scrollable ? Math.max(0, Math.min(1, scrollX / maxScroll)) : 0;
  const thumbLeftPct = scrollRatio * (100 - thumbWidthPct);

  return (
    <View style={styles.wrapper}>
      {/* Legend */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: PROGRESS_HIGH_COLOR }]} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>High (≥ 70%)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: PROGRESS_LOW_COLOR }]} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Low (&lt; 70%)</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContentWidth(w)}
        contentContainerStyle={styles.scrollContent}
      >
        {groups.map((group) => (
          <View key={group.formLevel} style={styles.formGroup}>
            <View style={[styles.barsRow, { borderBottomColor: colors.border }]}>
              {group.classes.map((cls) => {
                const clamped = Math.max(0, Math.min(100, Math.round(cls.progressPct)));
                const barHeight = Math.max(10, Math.round((clamped / 100) * MAX_BAR_HEIGHT));
                const barColor = clamped >= 70 ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;
                const axisLabel = formatShortClassLabel(
                  cls.shortLabel,
                  cls.className,
                  cls.formLevel
                );

                return (
                  <View key={cls.classId} style={styles.barColumn}>
                    <Text
                      style={[styles.pctLabel, { color: colors.textSecondary }]}
                      numberOfLines={1}
                    >
                      {clamped}%
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: barHeight,
                            backgroundColor: barColor,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[styles.classLabel, { color: colors.textPrimary }]}
                      numberOfLines={1}
                    >
                      {axisLabel}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text
              style={[TYPOGRAPHY.caption, styles.formLabel, { color: colors.textPrimary }]}
              numberOfLines={1}
            >
              {group.formLabel}
            </Text>
          </View>
        ))}
      </ScrollView>

      {/* Horizontal Tracking Bar under Forms */}
      <View style={[styles.trackerTrack, { backgroundColor: colors.border }]}>
        <View
          style={[
            styles.trackerThumb,
            {
              width: `${thumbWidthPct}%`,
              left: `${thumbLeftPct}%`,
              backgroundColor: colors.textSecondary,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACING.sm,
  },
  emptyText: {
    paddingHorizontal: SPACING.lg,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.full,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: SPACING.xs,
    gap: 20,
  },
  formGroup: {
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 1,
    paddingHorizontal: 2,
    paddingBottom: SPACING.xs,
    borderBottomWidth: 1,
  },
  barColumn: {
    alignItems: 'center',
    minWidth: 26,
    gap: 4,
  },
  pctLabel: {
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
  },
  barTrack: {
    height: MAX_BAR_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: 18,
  },
  barFill: {
    width: 18,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  classLabel: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  formLabel: {
    textAlign: 'center',
    fontWeight: '700',
  },
  trackerTrack: {
    height: 4,
    borderRadius: RADII.full,
    marginHorizontal: SPACING.lg,
    marginTop: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  trackerThumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: RADII.full,
  },
});
