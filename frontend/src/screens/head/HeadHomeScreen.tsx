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
import { headApi } from '../../api/endpoints';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { GroupedFormBarChart } from '../../components/GroupedFormBarChart';
import { OfflineBanner } from '../../components/OfflineBanner';
import { ProgressRing } from '../../components/ProgressRing';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { formatGreetingName } from '../../utils/nameUtils';
import { AddStaffModal, AddStudentModal } from './HeadQuickAddModals';
import { PeopleScreen } from './PeopleScreen';
import { SchoolProgressScreen } from './SchoolProgressScreen';

type HeadSubScreen = 'HOME' | 'SCHOOL_PROGRESS' | 'PEOPLE';

interface HeadHomeScreenProps {
  onCreateReport: () => void;
  onOpenAiPrompt: (prompt: string) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function resolveHeadDisplayName(fullName?: string | null): string {
  const trimmed = fullName?.trim() ?? '';
  if (!trimmed || trimmed.toLowerCase() === 'system administrator') {
    return 'Mrs Magwere';
  }
  return formatGreetingName(trimmed, 'Mrs Magwere');
}

/**
 * School Head Home Page matching the approved sketch:
 * 1. Header: Greeting ("Good Morning, Mrs Magwere") + Notification Bell
 * 2. Card 1: School Progress (circular progress ring, tappable -> weighted breakdown)
 * 3. Card 2: Attendance Today (Staff left | Students right, tappable -> Attendance Today)
 * 4. Quick Actions: Add Student | Add Staff | Create Report (NO "Add Marks")
 * 5. Current Term Progress: Grouped bar chart by Form (Form 1..6) in horizontal ScrollView
 */
export function HeadHomeScreen({ onCreateReport, onOpenAiPrompt }: HeadHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();

  const [subScreen, setSubScreen] = useState<HeadSubScreen>('HOME');
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [addStudentVisible, setAddStudentVisible] = useState(false);
  const [addStaffVisible, setAddStaffVisible] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(
    () => headApi.getDashboard(),
    [],
    'head-dashboard'
  );

  if (subScreen === 'SCHOOL_PROGRESS' && data) {
    return <SchoolProgressScreen dashboard={data} onBack={() => setSubScreen('HOME')} />;
  }

  if (subScreen === 'PEOPLE') {
    return (
      <PeopleScreen
        onBack={() => setSubScreen('HOME')}
        onDirectoryChanged={() => void refresh()}
        onDraftInAi={(prompt) => {
          setSubScreen('HOME');
          onOpenAiPrompt(prompt);
        }}
      />
    );
  }

  const displayName = resolveHeadDisplayName(user?.fullName);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* 1. HEADER */}
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              SCHOOL HEAD
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              {getTimeGreeting()}, {displayName}
            </Text>
          </View>
          <Pressable
            onPress={() => setNotifModalVisible(true)}
            accessibilityLabel="Notifications"
            style={[
              styles.bellButton,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
            {data && data.notifications.length > 0 ? (
              <View style={[styles.bellDot, { backgroundColor: colors.primaryColor }]} />
            ) : null}
          </Pressable>
        </View>

        {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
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

        {loading && !data ? (
          <View style={styles.skeletonStack}>
            <SkeletonCard height={96} />
            <SkeletonCard height={96} />
            <SkeletonCard height={140} />
          </View>
        ) : data ? (
          <>
            {/* 2. CARD 1: School Progress (Tappable) */}
            <Pressable
              onPress={() => setSubScreen('SCHOOL_PROGRESS')}
              style={({ pressed }) => [
                styles.card,
                styles.progressCardRow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <ProgressRing percentage={data.schoolProgressPct} size={68} strokeWidth={7} />
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    School Progress
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {data.termName}
                  {data.academicYearName ? ` · ${data.academicYearName}` : ''}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Tap to view marks, attendance, exercises &amp; behaviour
                </Text>
              </View>
            </Pressable>

            {/* 3. CARD 2: Unified Staff & Students (Attendance & Records) */}
            <Pressable
              onPress={() => setSubScreen('PEOPLE')}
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
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Staff &amp; Students
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </View>

              <View style={styles.splitRow}>
                {/* Left Column: Staff */}
                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, styles.colLabel, { color: colors.textSecondary }]}>
                    Staff · {data.staffAttendanceToday.total}
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {data.staffAttendanceToday.present} Present
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.staffAttendanceToday.absent} Absent
                  </Text>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                {/* Right Column: Students */}
                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, styles.colLabel, { color: colors.textSecondary }]}>
                    Students · {data.studentAttendanceToday.total}
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {data.studentAttendanceToday.present} Present
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.studentAttendanceToday.absent} Absent
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* 4. QUICK ACTIONS (EXACTLY 3 BUTTONS — NO "ADD MARKS") */}
            <View style={styles.sectionBlock}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Quick Actions
              </Text>
              <View style={styles.quickActionsRow}>
                <Pressable
                  onPress={() => setAddStudentVisible(true)}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="person-add-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Add Student
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setAddStaffVisible(true)}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="briefcase-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Add Staff
                  </Text>
                </Pressable>

                <Pressable
                  onPress={onCreateReport}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={17}
                    color={colors.primaryButtonText}
                  />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Create Report
                  </Text>
                </Pressable>
              </View>

              {/* One-Tap Monday Assembly Report */}
              <Pressable
                onPress={() => {
                  const lowClasses = data.formProgressGroups
                    .flatMap((g) => g.classes)
                    .filter((c) => c.progressPct < 70)
                    .map((c) => `${c.className} (${c.progressPct}%)`);
                  const exComp = data.progressComponents.find((c) => c.key === 'EXERCISES');
                  const prompt =
                    `Draft a concise, printable Monday Assembly Report for Friendship High School (${data.termName} ${data.academicYearName}). ` +
                    `Include: Attendance Today (Staff: ${data.staffAttendanceToday.present}/${data.staffAttendanceToday.total} present; ` +
                    `Students: ${data.studentAttendanceToday.present}/${data.studentAttendanceToday.total} present), ` +
                    `School Progress (${data.schoolProgressPct}% overall, Exercises: ${exComp?.scorePct ?? 0}%), ` +
                    `and classes needing attention below 70% target: ${lowClasses.length > 0 ? lowClasses.join(', ') : 'None — all classes on track'}. ` +
                    `Add 3 brief encouraging highlights and action points for staff and learners.`;
                  onOpenAiPrompt(prompt);
                }}
                style={({ pressed }) => [
                  styles.assemblyBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.primaryColor,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="megaphone-outline" size={16} color={colors.primaryColor} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700', flex: 1 }]}>
                  Monday Assembly Report
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* 5. CURRENT TERM PROGRESS CHART (GROUPED BY FORM) */}
            <View
              style={[
                styles.chartCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.chartHeader}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Current Term Progress
                </Text>
              </View>
              <GroupedFormBarChart groups={data.formProgressGroups} />
            </View>
          </>
        ) : null}
      </View>

      {/* Notifications Modal */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setNotifModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Notifications
              </Text>
              <Pressable onPress={() => setNotifModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {data && data.notifications.length > 0 ? (
              data.notifications.map((n) => (
                <View key={n.id} style={[styles.notifRow, { borderTopColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {n.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {n.timestamp}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {n.subtitle}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                You&apos;re all caught up.
              </Text>
            )}
          </View>
        </View>
      </Modal>

      <AddStudentModal
        visible={addStudentVisible}
        onClose={() => setAddStudentVisible(false)}
        onCreated={(msg) => {
          setNotice(msg);
          void refresh();
        }}
      />
      <AddStaffModal
        visible={addStaffVisible}
        onClose={() => setAddStaffVisible(false)}
        onCreated={(msg) => {
          setNotice(msg);
          void refresh();
        }}
      />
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  eyebrow: {
    letterSpacing: 0.8,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  skeletonStack: {
    gap: SPACING.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  chartCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  chartHeader: {
    paddingHorizontal: SPACING.lg,
    gap: 2,
  },
  progressCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  attendanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  attendanceTitle: {
    flex: 1,
    textAlign: 'center',
    paddingLeft: 18,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  metricCol: {
    flex: 1,
    gap: 2,
    paddingHorizontal: SPACING.xs,
  },
  colLabel: {
    fontWeight: '600',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
  },
  sectionBlock: {
    gap: SPACING.xs + 2,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  quickActionBtn: {
    flex: 1,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickActionText: {
    fontWeight: '600',
    textAlign: 'center',
  },
  assemblyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  notifRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: 2,
  },
});
