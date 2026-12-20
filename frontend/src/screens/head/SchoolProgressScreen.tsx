import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HeadDashboardResponse } from '../../api/types';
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
  key: string;
  title: string;
  subtitle: string;
  scorePct: number;
}

export function SchoolProgressScreen({ dashboard, onBack }: SchoolProgressScreenProps) {
  const { colors } = useTheme();

  const byKey = new Map(dashboard.progressComponents.map((c) => [c.key, c.scorePct]));
  const cards: MetricCardItem[] = [
    {
      key: 'PASS_RATE',
      title: 'Pass Rate',
      subtitle: 'Exam & test marks',
      scorePct: byKey.get('PASS_RATE') ?? 0,
    },
    {
      key: 'ATTENDANCE',
      title: 'Attendance',
      subtitle: 'Daily registers',
      scorePct: byKey.get('ATTENDANCE') ?? 0,
    },
    {
      key: 'EXERCISES',
      title: 'Exercises',
      subtitle: 'Work completed',
      scorePct: byKey.get('EXERCISES') ?? 0,
    },
    {
      key: 'BEHAVIOUR',
      title: 'Behaviour',
      subtitle: 'Conduct',
      scorePct: byKey.get('BEHAVIOUR') ?? 0,
    },
  ];

  const isOnTrack = dashboard.schoolProgressPct >= 70;
  const termLine = `${dashboard.termName}${dashboard.academicYearName ? ` · ${dashboard.academicYearName}` : ''} · All active classes`;

  const renderMetricCard = (item: MetricCardItem) => {
    const clamped = Math.max(0, Math.min(100, Math.round(item.scorePct)));
    const barColor = clamped >= 70 ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;

    return (
      <View
        key={item.key}
        style={[
          styles.metricCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[TYPOGRAPHY.caption, styles.metricTitle, { color: colors.textSecondary }]}>
          {item.title}
        </Text>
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
          {item.subtitle}
        </Text>
      </View>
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
          Exercises and Behaviour are updated by subject teachers.
        </Text>
      </View>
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
});
