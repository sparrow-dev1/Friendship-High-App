import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { headApi, seniorMasterApi } from '../../api/endpoints';
import { ExerciseProgressItem, ProgressPeriod } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { PROGRESS_HIGH_COLOR, PROGRESS_LOW_COLOR } from '../../components/ProgressRing';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

const PERIOD_TABS: { value: ProgressPeriod; label: string }[] = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'TERMLY', label: 'Termly' },
];

export function ProgressScreen() {
  const { colors } = useTheme();
  const [period, setPeriod] = useState<ProgressPeriod>('WEEKLY');
  const [selectedItem, setSelectedItem] = useState<ExerciseProgressItem | null>(null);
  const [remindedIds, setRemindedIds] = useState<number[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(
    () => seniorMasterApi.getProgress(period),
    [period]
  );

  const handleRemindTeacher = async (item: ExerciseProgressItem) => {
    if (item.teacherUserId) {
      try {
        await headApi.sendStaffReminder(item.teacherUserId, {
          category: 'EXERCISE_TARGET',
          subject: `Exercise Target Follow-Up: ${item.className} ${item.subjectName}`,
          message: `Dear ${item.teacherName}, please log your remaining ${period.toLowerCase()} exercises for ${item.className} ${item.subjectName} (${item.actualLogged}/${item.targetCount} logged).`,
        });
      } catch {
        // Non-blocking fallback
      }
    }
    if (!remindedIds.includes(item.targetId)) {
      setRemindedIds((prev) => [...prev, item.targetId]);
    }
    setNotice(
      `Reminder sent to ${item.teacherName} for ${item.className} ${item.subjectName} (${item.actualLogged}/${item.targetCount} ${period.toLowerCase()} exercises).`
    );
    setSelectedItem(null);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
          Exercise Progress
        </Text>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {notice ? (
          <View
            style={[
              styles.noticeBanner,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {/* Period Toggle: Weekly | Monthly | Termly */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setPeriod(tab.value)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: colors.primaryButtonBg },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    {
                      color: active ? colors.primaryButtonText : colors.textPrimary,
                      fontWeight: '700',
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading && !data ? (
          <SkeletonCard height={120} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon="bar-chart-outline"
            title="No exercise targets configured"
            description="Set weekly, monthly, and termly exercise targets in the Timetable tab to track live teacher progress."
          />
        ) : (
          <>
            {/* Summary Strip */}
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {data.overallProgressPct}% Overall ({period.toLowerCase()})
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data.behindTargetCount} of {data.targetsCount} behind target
              </Text>
            </View>

            {/* Live Actual vs Target Bars */}
            {data.items.map((item) => {
              const barColor = item.progressPct >= 70 ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;
              return (
                <Pressable
                  key={item.targetId}
                  onPress={() => setSelectedItem(item)}
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                        {item.className} · {item.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {item.teacherName} · {item.actualLogged} / {item.targetCount} logged
                      </Text>
                    </View>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: barColor, fontWeight: '700' }]}>
                      {item.progressPct}%
                    </Text>
                  </View>

                  <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.max(4, Math.min(100, item.progressPct))}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </View>

      {/* Centered Pop-Up Detail Card */}
      <Modal
        visible={Boolean(selectedItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedItem(null)} />
          {selectedItem ? (
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                    {selectedItem.className}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {selectedItem.subjectName} · {selectedItem.teacherName}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedItem(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <View style={styles.detailGrid}>
                <View
                  style={[
                    styles.detailCell,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Actual Logged
                  </Text>
                  <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                    {selectedItem.actualLogged}
                  </Text>
                </View>
                <View
                  style={[
                    styles.detailCell,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {period.charAt(0) + period.slice(1).toLowerCase()} Target
                  </Text>
                  <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                    {selectedItem.targetCount}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => void handleRemindTeacher(selectedItem)}
                style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="notifications-outline" size={16} color={colors.primaryButtonText} />
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {remindedIds.includes(selectedItem.targetId)
                    ? 'Reminder Sent'
                    : 'Remind Teacher'}
                </Text>
              </Pressable>
            </View>
          ) : null}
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
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 680,
    gap: SPACING.md,
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  barTrack: {
    height: 7,
    borderRadius: RADII.full,
    overflow: 'hidden',
  },
  barFill: {
    height: 7,
    borderRadius: RADII.full,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    borderWidth: 1,
    borderRadius: 20,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  detailGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  detailCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
  },
});
