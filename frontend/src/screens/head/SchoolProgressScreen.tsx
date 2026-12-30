import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ClassProgressBarItem, HeadDashboardResponse } from '../../api/types';
import {
  PROGRESS_HIGH_COLOR,
  PROGRESS_LOW_COLOR,
  ProgressRing,
} from '../../components/ProgressRing';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface SchoolProgressScreenProps {
  dashboard: HeadDashboardResponse;
  onBack: () => void;
}

interface MetricCardItem {
  key: 'PASS_RATE' | 'ATTENDANCE' | 'EXERCISES' | 'BEHAVIOUR';
  title: string;
  subtitle: string;
  scorePct: number;
  targetPct: number;
}

export function SchoolProgressScreen({ dashboard, onBack }: SchoolProgressScreenProps) {
  const { colors } = useTheme();
  const [selectedMetric, setSelectedMetric] = useState<MetricCardItem | null>(null);

  const byKey = new Map(dashboard.progressComponents.map((c) => [c.key, c.scorePct]));
  const cards: MetricCardItem[] = [
    {
      key: 'PASS_RATE',
      title: 'Pass Rate',
      subtitle: 'Exam & test marks',
      scorePct: byKey.get('PASS_RATE') ?? 0,
      targetPct: dashboard.passRateTargetPct ?? 70,
    },
    {
      key: 'ATTENDANCE',
      title: 'Attendance',
      subtitle: 'Daily registers',
      scorePct: byKey.get('ATTENDANCE') ?? 0,
      targetPct: dashboard.attendanceTargetPct ?? 90,
    },
    {
      key: 'EXERCISES',
      title: 'Exercises',
      subtitle: 'Work completed',
      scorePct: byKey.get('EXERCISES') ?? 0,
      targetPct: dashboard.exerciseTargetPct ?? 80,
    },
    {
      key: 'BEHAVIOUR',
      title: 'Behaviour',
      subtitle: 'Conduct',
      scorePct: byKey.get('BEHAVIOUR') ?? 0,
      targetPct: dashboard.attendanceTargetPct ?? 80,
    },
  ];

  const isOnTrack = dashboard.schoolProgressPct >= 70;
  const termLine = `${dashboard.termName}${dashboard.academicYearName ? ` · ${dashboard.academicYearName}` : ''} · All active classes`;

  const selectedClassRows = useMemo<ClassProgressBarItem[]>(() => {
    if (!selectedMetric) return [];
    const fromMetric = dashboard.metricClassBreakdowns?.[selectedMetric.key];
    const rows =
      fromMetric && fromMetric.length > 0
        ? fromMetric
        : dashboard.formProgressGroups.flatMap((g) => g.classes);

    return [...rows].sort(
      (a, b) => a.formLevel - b.formLevel || a.className.localeCompare(b.className)
    );
  }, [selectedMetric, dashboard]);

  const getBarColor = (pct: number, target: number) => {
    if (pct >= target) return colors.primaryColor;
    if (pct >= Math.max(40, target - 15)) return '#D97706'; // amber
    return '#DC2626'; // red
  };

  const renderMetricCard = (item: MetricCardItem) => {
    const clamped = Math.max(0, Math.min(100, Math.round(item.scorePct)));
    const barColor = clamped >= item.targetPct ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;

    return (
      <Pressable
        key={item.key}
        onPress={() => setSelectedMetric(item)}
        style={({ pressed }) => [
          styles.metricCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.cardTitleRow}>
          <Text style={[TYPOGRAPHY.caption, styles.metricTitle, { color: colors.textSecondary }]}>
            {item.title}
          </Text>
          <Ionicons name="bar-chart-outline" size={14} color={colors.primaryColor} />
        </View>
        <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
          {clamped}%
        </Text>
        <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.barFill,
              {
                width: `${Math.max(4, clamped)}%`,
                backgroundColor: barColor,
              },
            ]}
          />
        </View>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]} numberOfLines={1}>
          {item.subtitle} · Tap for classes
        </Text>
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.inner}>
        {/* Header */}
        <Pressable onPress={onBack} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
        </Pressable>

        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>School Progress</Text>

        {/* Top Summary Card */}
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <ProgressRing percentage={dashboard.schoolProgressPct} size={78} strokeWidth={8} />
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              {isOnTrack ? 'On Track' : 'Needs Attention'}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {termLine}
            </Text>
          </View>
        </View>

        {/* Clean 2x2 Grid */}
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
          How Students Are Doing
        </Text>

        <View style={styles.grid}>
          <View style={styles.gridRow}>
            {renderMetricCard(cards[0])}
            {renderMetricCard(cards[1])}
          </View>
          <View style={styles.gridRow}>
            {renderMetricCard(cards[2])}
            {renderMetricCard(cards[3])}
          </View>
        </View>

        {/* Single Subtle Footnote */}
        <Text style={[TYPOGRAPHY.caption, styles.footnote, { color: colors.textSecondary }]}>
          Tap any metric card above to inspect class-by-class horizontal progress bars.
        </Text>
      </View>

      {/* Interactive Horizontal Class Breakdown Bottom Sheet / Modal */}
      <Modal
        visible={selectedMetric !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMetric(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedMetric(null)} />
          <View
            style={[
              styles.bottomSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.flex}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {selectedMetric?.title} by Class
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Target: {selectedMetric?.targetPct ?? 70}% · Form 1 to highest grade
                </Text>
              </View>
              <Pressable onPress={() => setSelectedMetric(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetList}>
              {selectedClassRows.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No active classes recorded for this term yet.
                </Text>
              ) : (
                selectedClassRows.map((row) => {
                  const pct = Math.max(0, Math.min(100, Math.round(row.progressPct)));
                  const fillColor = getBarColor(pct, selectedMetric?.targetPct ?? 70);
                  return (
                    <View key={row.classId} style={styles.hBarRow}>
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          styles.hBarLabel,
                          { color: colors.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {row.className}
                      </Text>
                      <View style={[styles.hBarTrack, { backgroundColor: colors.border }]}>
                        <View
                          style={[
                            styles.hBarFill,
                            {
                              width: `${Math.max(4, pct)}%`,
                              backgroundColor: fillColor,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          styles.hBarPct,
                          { color: fillColor },
                        ]}
                      >
                        {pct}%
                      </Text>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 680,
    gap: SPACING.md,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  flex: {
    flex: 1,
    gap: 4,
  },
  grid: {
    gap: SPACING.md,
  },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  metricCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricTitle: {
    fontWeight: '600',
  },
  barTrack: {
    height: 6,
    borderRadius: RADII.full,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    borderRadius: RADII.full,
  },
  footnote: {
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: RADII.lg + 4,
    borderTopRightRadius: RADII.lg + 4,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
    maxHeight: '78%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sheetScroll: {
    maxHeight: 420,
  },
  sheetList: {
    gap: SPACING.sm + 2,
    paddingBottom: SPACING.md,
  },
  hBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  hBarLabel: {
    width: 108,
    fontWeight: '600',
  },
  hBarTrack: {
    flex: 1,
    height: 12,
    borderRadius: RADII.full,
    overflow: 'hidden',
  },
  hBarFill: {
    height: 12,
    borderRadius: RADII.full,
  },
  hBarPct: {
    width: 40,
    textAlign: 'right',
    fontWeight: '700',
  },
});
