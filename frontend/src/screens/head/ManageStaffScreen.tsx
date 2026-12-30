import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { headApi } from '../../api/endpoints';
import { StaffPerformanceItem } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface ManageStaffScreenProps {
  onBack: () => void;
}

type FilterMode = 'ALL' | 'NEEDS_ATTENTION' | 'ON_TRACK';

export function ManageStaffScreen({ onBack }: ManageStaffScreenProps) {
  const { colors } = useTheme();
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Send Reminder Modal state
  const [reminderTarget, setReminderTarget] = useState<StaffPerformanceItem | null>(null);
  const [reminderSubject, setReminderSubject] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi<StaffPerformanceItem[]>(
    () => headApi.getStaffPerformance(),
    [],
    'head-staff-performance'
  );

  const summary = useMemo(() => {
    const list = data ?? [];
    const underperforming = list.filter((s) => s.underperforming).length;
    const totalOverdue = list.reduce((acc, s) => acc + s.overdueMarksCount, 0);
    return {
      total: list.length,
      underperforming,
      onTrack: Math.max(0, list.length - underperforming),
      totalOverdue,
    };
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((item) => {
      if (filterMode === 'NEEDS_ATTENTION' && !item.underperforming) return false;
      if (filterMode === 'ON_TRACK' && item.underperforming) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.roleLabel.toLowerCase().includes(q) ||
        item.classesAndSubjects.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [data, filterMode, search]);

  const openReminderModal = (staff: StaffPerformanceItem) => {
    setReminderTarget(staff);
    setModalError(null);
    if (staff.overdueMarksCount > 0) {
      setReminderSubject('Overdue Marks Submission Reminder');
      setReminderMessage(
        `Dear ${staff.fullName}, please submit your ${staff.overdueMarksCount} pending mark sheet(s) so term progress reports remain up to date. Thank you for your continued dedication.`
      );
    } else if (staff.underperforming) {
      setReminderSubject('Class Engagement & Targets Check-In');
      setReminderMessage(
        `Dear ${staff.fullName}, let's review your current class progress (${staff.passRatePct}% pass rate, ${staff.exercisesSubmittedPct}% exercises) and support learners ahead of upcoming assessments.`
      );
    } else {
      setReminderSubject('Term Progress Appreciation & Follow-up');
      setReminderMessage(
        `Dear ${staff.fullName}, thank you for keeping your registers, exercises (${staff.exercisesSubmittedPct}%), and marks on schedule. Keep up the great work!`
      );
    }
  };

  const handleSendReminder = async () => {
    if (!reminderTarget) return;
    if (!reminderSubject.trim() || !reminderMessage.trim()) {
      setModalError('Enter both a subject and message.');
      return;
    }
    setSending(true);
    setModalError(null);
    try {
      const res = await headApi.sendStaffReminder(reminderTarget.userId, {
        category: reminderTarget.overdueMarksCount > 0 ? 'LATE_MARKS' : 'PERFORMANCE',
        subject: reminderSubject.trim(),
        message: reminderMessage.trim(),
      });
      setNotice(`In-app reminder sent to ${res.recipientName}.`);
      setReminderTarget(null);
      await refresh();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to send reminder.');
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Pressable onPress={onBack} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '600' }]}>
            Back to Home
          </Text>
        </Pressable>

        <View>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            Staff Performance
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            Sorted by lowest performance &amp; overdue mark submissions
          </Text>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {notice ? (
          <View
            style={[
              styles.notice,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {/* Summary KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.metricValue, { color: '#DC2626', fontSize: 22 }]}>
              {summary.underperforming}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Needs Attention
            </Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.metricValue, { color: '#D97706', fontSize: 22 }]}>
              {summary.totalOverdue}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Overdue Marks
            </Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.metricValue, { color: '#16A34A', fontSize: 22 }]}>
              {summary.onTrack}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>On Track</Text>
          </View>
        </View>

        {/* Search & Filter Pills */}
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search teacher, department, or class..."
          placeholderTextColor={colors.textSecondary}
          style={[
            styles.searchInput,
            {
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />

        <View style={styles.filterRow}>
          {(
            [
              { key: 'ALL', label: `All (${summary.total})` },
              { key: 'NEEDS_ATTENTION', label: `Needs Attention (${summary.underperforming})` },
              { key: 'ON_TRACK', label: `On Track (${summary.onTrack})` },
            ] as const
          ).map((pill) => {
            const active = filterMode === pill.key;
            return (
              <Pressable
                key={pill.key}
                onPress={() => setFilterMode(pill.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.primaryButtonBg : colors.card,
                    borderColor: active ? colors.primaryButtonBg : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    {
                      color: active ? colors.primaryButtonText : colors.textPrimary,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}
                >
                  {pill.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Staff Cards */}
        {loading && !data ? (
          <View style={styles.stack}>
            <SkeletonCard height={130} />
            <SkeletonCard height={130} />
          </View>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="No matching staff members"
            description="Adjust your filter or add teaching staff to track performance."
          />
        ) : (
          <View style={styles.stack}>
            {filtered.map((staff) => (
              <View
                key={staff.userId}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: staff.underperforming ? '#DC2626' : colors.border,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {staff.fullName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {staff.roleLabel} · {staff.department}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: staff.underperforming ? '#FEE2E2' : '#DCFCE7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: staff.underperforming ? '#DC2626' : '#16A34A' },
                      ]}
                    >
                      {staff.underperforming ? 'NEEDS FOLLOW-UP' : 'ON TRACK'}
                    </Text>
                  </View>
                </View>

                {staff.classesAndSubjects.length > 0 ? (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {staff.classesAndSubjects.slice(0, 4).join(' • ')}
                    {staff.classesAndSubjects.length > 4
                      ? ` +${staff.classesAndSubjects.length - 4} more`
                      : ''}
                  </Text>
                ) : (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    No classes allocated yet
                  </Text>
                )}

                {/* Metrics Grid */}
                <View style={styles.metricsRow}>
                  <View style={[styles.metricBox, { backgroundColor: colors.background }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Pass Rate
                    </Text>
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        {
                          color: staff.passRatePct < 70 ? '#DC2626' : colors.textPrimary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {staff.passRatePct}%
                    </Text>
                  </View>
                  <View style={[styles.metricBox, { backgroundColor: colors.background }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Exercises
                    </Text>
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        {
                          color: staff.exercisesSubmittedPct < 80 ? '#D97706' : colors.textPrimary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {staff.exercisesSubmittedPct}%
                    </Text>
                  </View>
                  <View style={[styles.metricBox, { backgroundColor: colors.background }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Overdue
                    </Text>
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        {
                          color: staff.overdueMarksCount > 0 ? '#DC2626' : '#16A34A',
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {staff.overdueMarksCount}
                    </Text>
                  </View>
                  <View style={[styles.metricBox, { backgroundColor: colors.background }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Attendance
                    </Text>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {staff.attendancePct}%
                    </Text>
                  </View>
                </View>

                {staff.attentionFlags.length > 0 ? (
                  <View style={styles.flagRow}>
                    {staff.attentionFlags.map((flag, idx) => (
                      <View key={idx} style={styles.flagChip}>
                        <Text style={styles.flagText}>{flag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {staff.lastRemindedAt ? `Last reminded: ${staff.lastRemindedAt}` : 'No reminders sent'}
                  </Text>
                  <Pressable
                    onPress={() => openReminderModal(staff)}
                    style={({ pressed }) => [
                      styles.remindBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name="notifications-outline"
                      size={14}
                      color={colors.primaryButtonText}
                    />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      Send Reminder
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Send Reminder Modal */}
      <Modal
        visible={reminderTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReminderTarget(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setReminderTarget(null)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Send Reminder · {reminderTarget?.fullName}
              </Text>
              <Pressable onPress={() => setReminderTarget(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {modalError ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{modalError}</Text>
            ) : null}

            <TextInput
              value={reminderSubject}
              onChangeText={setReminderSubject}
              placeholder="Reminder subject"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />

            <TextInput
              value={reminderMessage}
              onChangeText={setReminderMessage}
              placeholder="Encouragement or follow-up message"
              placeholderTextColor={colors.textSecondary}
              multiline
              numberOfLines={4}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 96,
                  textAlignVertical: 'top',
                },
              ]}
            />

            <View style={styles.filterRow}>
              <Pressable
                onPress={() => setReminderTarget(null)}
                style={[styles.secondaryBtn, { borderColor: colors.border, flex: 1 }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={sending}
                onPress={() => void handleSendReminder()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    flex: 1,
                    opacity: sending ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {sending ? 'Sending...' : 'Send Notification'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 2,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  filterPill: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  stack: {
    gap: SPACING.md,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md + 2,
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: { flex: 1, gap: 2 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.xs + 2,
  },
  metricBox: {
    flex: 1,
    borderRadius: RADII.sm,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  flagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  flagChip: {
    backgroundColor: '#FEE2E2',
    borderRadius: RADII.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  flagText: {
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '600',
  },
  remindBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  primaryBtn: {
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  secondaryBtn: {
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
});
