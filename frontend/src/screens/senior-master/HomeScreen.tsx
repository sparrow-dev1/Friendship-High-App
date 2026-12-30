import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { academicsApi, headApi, seniorMasterApi } from '../../api/endpoints';
import {
  ExerciseProgressItem,
  ExerciseProgressResponse,
  ExerciseTargetResponse,
  ManagedClassItem,
  SubjectResponse,
  TeacherOptionItem,
  TimetableUploadPreviewResponse,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { GroupedFormBarChart } from '../../components/GroupedFormBarChart';
import { NotificationBellButton } from '../../components/NotificationBellButton';
import { OfflineBanner } from '../../components/OfflineBanner';
import {
  PROGRESS_HIGH_COLOR,
  PROGRESS_LOW_COLOR,
  ProgressRing,
} from '../../components/ProgressRing';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface SeniorMasterHomeScreenProps {
  onOpenManageClasses: () => void;
  onOpenProgress: () => void;
}

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function SeniorMasterHomeScreen({
  onOpenManageClasses,
  onOpenProgress,
}: SeniorMasterHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [subScreen, setSubScreen] = useState<'HOME' | 'CLASSES_TARGETS'>('HOME');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Manual Add Slot modal state
  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [slotClassId, setSlotClassId] = useState<number | null>(null);
  const [slotSubjectId, setSlotSubjectId] = useState<number | null>(null);
  const [slotTeacherId, setSlotTeacherId] = useState<number | undefined>(undefined);
  const [slotDay, setSlotDay] = useState<string>('MONDAY');
  const [slotPeriod, setSlotPeriod] = useState<number>(1);
  const [slotRoom, setSlotRoom] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  // Timetable Document Upload & Preview state
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [previewData, setPreviewData] = useState<TimetableUploadPreviewResponse | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [publishing, setPublishing] = useState(false);

  // Remind Teacher Modal state
  const [remindTarget, setRemindTarget] = useState<ExerciseProgressItem | null>(null);
  const [remindSubject, setRemindSubject] = useState('');
  const [remindMessage, setRemindMessage] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi<{
    progress: ExerciseProgressResponse;
    classes: ManagedClassItem[];
    targets: ExerciseTargetResponse[];
    subjects: SubjectResponse[];
    teachers: TeacherOptionItem[];
  }>(
    async () => {
      const [progress, classes, targets, subjects, teachers] = await Promise.all([
        seniorMasterApi.getProgress('WEEKLY'),
        seniorMasterApi.listManagedClasses(),
        seniorMasterApi.listTargets(),
        academicsApi.getSubjects(true),
        seniorMasterApi.listTeachers(),
      ]);
      return { progress, classes, targets, subjects, teachers };
    },
    [],
    'senior-master-home'
  );

  const progress = data?.progress ?? null;
  const resolvedTitle =
    user?.leadershipTitle === 'SENIOR_WOMAN' || user?.primaryRole === 'SENIOR_WOMAN'
      ? 'SENIOR WOMAN'
      : user?.leadershipTitle === 'SENIOR_MASTER' || user?.primaryRole === 'SENIOR_MASTER'
        ? 'SENIOR MASTER'
        : 'SENIOR TEACHER';
  const roleTitle = resolvedTitle;
  const displayName = user?.fullName?.trim() || 'Senior Teacher';
  const behindItems = (progress?.items ?? []).filter((i) => i.behindTarget).slice(0, 4);

  const openRemindModal = (item: ExerciseProgressItem) => {
    setRemindTarget(item);
    setRemindSubject(`Exercise Target Follow-Up: ${item.className} ${item.subjectName}`);
    setRemindMessage(
      `Dear ${item.teacherName}, please log your remaining exercises for ${item.className} ${item.subjectName} (${item.actualLogged}/${item.targetCount} logged so far, ${item.progressPct}%). Keep up the great effort!`
    );
    setActionError(null);
  };

  const handleSendReminder = async () => {
    if (!remindTarget) return;
    if (!remindSubject.trim() || !remindMessage.trim()) {
      setActionError('Enter both a reminder subject and message.');
      return;
    }
    if (!remindTarget.teacherUserId) {
      setNotice(
        `Reminder queued for ${remindTarget.teacherName} (${remindTarget.className} · ${remindTarget.subjectName}).`
      );
      setRemindTarget(null);
      return;
    }
    setSendingReminder(true);
    setActionError(null);
    try {
      await headApi.sendStaffReminder(remindTarget.teacherUserId, {
        category: 'EXERCISE_TARGET',
        subject: remindSubject.trim(),
        message: remindMessage.trim(),
      });
      setNotice(`In-app reminder sent to ${remindTarget.teacherName}.`);
      setRemindTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send reminder.');
    } finally {
      setSendingReminder(false);
    }
  };

  const openAddSlotModal = () => {
    setSlotClassId(data?.classes[0]?.id ?? null);
    setSlotSubjectId(data?.subjects[0]?.id ?? null);
    setSlotTeacherId(data?.teachers[0]?.userId);
    setSlotDay('MONDAY');
    setSlotPeriod(1);
    setSlotRoom('');
    setActionError(null);
    setSlotModalVisible(true);
  };

  const handleSaveSlot = async () => {
    if (!slotClassId || !slotSubjectId) {
      setActionError('Select both a class and a subject.');
      return;
    }
    setSavingSlot(true);
    setActionError(null);
    try {
      const saved = await seniorMasterApi.createTimetableSlot({
        classId: slotClassId,
        subjectId: slotSubjectId,
        teacherId: slotTeacherId,
        dayOfWeek: slotDay,
        periodNumber: slotPeriod,
        room: slotRoom.trim() || undefined,
      });
      setNotice(
        `Added slot: ${saved.className} · ${saved.subjectName} (${saved.dayOfWeek.slice(0, 3)} P${saved.periodNumber}).`
      );
      setSlotModalVisible(false);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleUploadTimetable = async () => {
    setActionError(null);
    setNotice(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      setUploadingDoc(true);
      const preview = await seniorMasterApi.uploadTimetable({
        uri: asset.uri,
        name: asset.name || 'timetable.pdf',
        type: asset.mimeType || 'application/octet-stream',
        file: (asset as unknown as { file?: Blob }).file,
      });
      setPreviewData(preview);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to parse timetable document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handlePublishPreview = async () => {
    if (!previewData) return;
    const validEntries = previewData.entries
      .filter((e) => e.matched && e.classId !== null && e.subjectId !== null)
      .map((e) => ({
        classId: e.classId as number,
        subjectId: e.subjectId as number,
        secondarySubjectId: e.secondarySubjectId ?? undefined,
        teacherId: e.teacherId ?? undefined,
        dayOfWeek: e.dayOfWeek,
        periodNumber: e.periodNumber,
        room: e.room ?? undefined,
      }));

    if (validEntries.length === 0) {
      setActionError('No matched timetable slots are ready to publish.');
      return;
    }

    setPublishing(true);
    setActionError(null);
    try {
      const res = await seniorMasterApi.publishTimetable({
        replaceExisting,
        entries: validEntries,
      });
      setPreviewData(null);
      setNotice(
        `Published ${res.publishedCount} timetable slots for all teachers${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}.`
      );
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to publish timetable.');
    } finally {
      setPublishing(false);
    }
  };

  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* HEADER */}
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              {roleTitle}
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              {getTimeGreeting()}, {displayName}
            </Text>
          </View>
          <NotificationBellButton fallbackCount={progress?.behindTargetCount ?? 0} />
        </View>

        {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {actionError ? <ErrorBanner message={actionError} onRetry={() => setActionError(null)} /> : null}
        {notice ? (
          <View style={[styles.notice, { backgroundColor: colors.successBg, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {loading && !progress ? (
          <View style={styles.skeletonStack}>
            <SkeletonCard height={92} />
            <SkeletonCard height={92} />
            <SkeletonCard height={110} />
          </View>
        ) : progress ? (
          <>
            {/* CARD 1: Exercise Target Progress Ring */}
            <Pressable
              onPress={onOpenProgress}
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
              <ProgressRing percentage={progress.overallProgressPct} size={68} strokeWidth={7} />
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Exercise Target Progress
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {progress.termName}
                  {progress.academicYearName ? ` · ${progress.academicYearName}` : ''} · Weekly quota
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Actual teacher exercises ÷ target × 100
                </Text>
              </View>
            </Pressable>

            {/* CARD 2: Classes & Targets — opens dedicated page on tap */}
            <Pressable
              onPress={() => setSubScreen('CLASSES_TARGETS')}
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
                  Classes &amp; Targets
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </View>

              <View style={styles.splitRow}>
                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Active Classes
                  </Text>
                  <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                    {data?.classes.length ?? progress.activeClassesCount}
                  </Text>
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Exercise Targets
                  </Text>
                  <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                    {data?.targets.length ?? progress.targetsCount}
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* TIMETABLE & QUICK ACTIONS: Add Slot + Upload Timetable + Manage Classes */}
            <View style={styles.sectionBlock}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Timetable &amp; Quick Actions
              </Text>
              <View style={styles.quickActionsRow}>
                <Pressable
                  onPress={openAddSlotModal}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="add-circle-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Add Slot
                  </Text>
                </Pressable>

                <Pressable
                  disabled={uploadingDoc}
                  onPress={() => void handleUploadTimetable()}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: uploadingDoc || pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Ionicons name="cloud-upload-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    {uploadingDoc ? 'Parsing...' : 'Upload Timetable'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={onOpenManageClasses}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="school-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Manage Classes
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* CARD 3: Attention Needed */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Attention Needed
                </Text>
                <Pressable onPress={onOpenProgress}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '600' }]}>
                    View Full Progress →
                  </Text>
                </Pressable>
              </View>

              {progress.targetsCount === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No exercise targets set yet. Open Manage Classes to set weekly, monthly, and termly quotas.
                </Text>
              ) : behindItems.length === 0 ? (
                <View style={styles.attentionRow}>
                  <View style={[styles.dot, { backgroundColor: PROGRESS_HIGH_COLOR }]} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                    All classes are on track with this week&apos;s exercise targets.
                  </Text>
                </View>
              ) : (
                behindItems.map((item, idx) => (
                  <View
                    key={item.targetId}
                    style={[
                      styles.attentionRow,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: colors.primaryColor }]} />
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                        {item.className} · {item.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {item.teacherName} · {item.actualLogged}/{item.targetCount} logged ({item.progressPct}%)
                      </Text>
                    </View>
                    <Text style={[TYPOGRAPHY.caption, { color: PROGRESS_LOW_COLOR, fontWeight: '700' }]}>
                      Behind
                    </Text>
                    <Pressable
                      onPress={() => openRemindModal(item)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: colors.primaryButtonBg,
                          borderColor: colors.primaryButtonBg,
                          paddingVertical: 5,
                          paddingHorizontal: 10,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                        Remind
                      </Text>
                    </Pressable>
                  </View>
                ))
              )}
            </View>

            {/* CHART: Exercise Progress by Form */}
            <View style={[styles.chartCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.chartHeader, styles.rowBetween]}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Target Progress by Form
                </Text>
                <Pressable onPress={onOpenProgress}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '600' }]}>
                    View Full Progress →
                  </Text>
                </Pressable>
              </View>
              <GroupedFormBarChart groups={progress.formProgressGroups} />
            </View>
          </>
        ) : null}
      </View>

      {/* MANUAL ADD SLOT MODAL */}
      <Modal
        visible={slotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSlotModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSlotModalVisible(false)} />
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Add Timetable Slot
                </Text>
                <Pressable onPress={() => setSlotModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Class</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(data?.classes ?? []).map((cls) => {
                  const active = slotClassId === cls.id;
                  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
                    <Pressable
                      key={cls.id}
                      onPress={() => setSlotClassId(cls.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: active ? colors.primaryButtonText : colors.textPrimary }]}>
                        {cls.displayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(data?.subjects ?? []).map((s) => {
                  const active = slotSubjectId === s.id;
                  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
                    <Pressable
                      key={s.id}
                      onPress={() => setSlotSubjectId(s.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: active ? colors.primaryButtonText : colors.textPrimary }]}>
                        {s.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Teacher</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(data?.teachers ?? []).map((t) => {
                  const active = slotTeacherId === t.userId;
                  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
                    <Pressable
                      key={t.userId}
                      onPress={() => setSlotTeacherId(t.userId)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: active ? colors.primaryButtonText : colors.textPrimary }]}>
                        {t.fullName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Day</Text>
              <View style={styles.chipRowWrap}>
                {DAYS.map((d) => {
                  const active = slotDay === d;
                  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
                    <Pressable
                      key={d}
                      onPress={() => setSlotDay(d)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: active ? colors.primaryButtonText : colors.textPrimary }]}>
                        {d.slice(0, 3)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Period (P1–P9)</Text>
              <View style={styles.chipRowWrap}>
                {PERIODS.map((p) => {
                  const active = slotPeriod === p;
                  if (subScreen === 'CLASSES_TARGETS' && progress) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable
            onPress={() => setSubScreen('HOME')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              Back to Home
            </Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                Classes &amp; Targets
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {data?.classes.length ?? progress.activeClassesCount} active classes ·{' '}
                {data?.targets.length ?? progress.targetsCount} exercise targets
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setSubScreen('HOME');
                onOpenManageClasses();
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.primaryButtonBg,
                  borderColor: colors.primaryButtonBg,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Manage All
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              ACTIVE CLASSES &amp; TEACHERS
            </Text>
            {(data?.classes ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes created yet. Tap Manage All to create Form 1–6 classes.
              </Text>
            ) : (
              (data?.classes ?? []).map((cls, idx) => (
                <View
                  key={cls.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {cls.displayName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Class Teacher: {cls.classTeacherName || 'Unassigned'} ·{' '}
                      {cls.subjectTeachers.length} subject(s)
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                    {cls.targetsCount} targets
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              EXERCISE TARGETS (WEEKLY / MONTHLY / TERMLY)
            </Text>
            {(data?.targets ?? []).length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No exercise targets configured yet.
              </Text>
            ) : (
              (data?.targets ?? []).map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.inlineClassRow,
                    idx === 0 && { borderTopWidth: 0, paddingTop: 2 },
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {t.className} · {t.subjectName}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
                    <Pressable
                      key={p}
                      onPress={() => setSlotPeriod(p)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: active ? colors.primaryButtonText : colors.textPrimary }]}>
                        P{p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={slotRoom}
                onChangeText={setSlotRoom}
                placeholder="Room (optional, e.g. Lab 2)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Pressable
                disabled={savingSlot}
                onPress={() => void handleSaveSlot()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingSlot ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingSlot ? 'Saving...' : 'Save Timetable Slot'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* TIMETABLE UPLOAD PREVIEW & PUBLISH MODAL */}
      <Modal
        visible={previewData !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewData(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPreviewData(null)} />
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Confirm Timetable Upload
              </Text>
              <Pressable onPress={() => setPreviewData(null)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {previewData ? (
              <>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  File: {previewData.fileName} · {previewData.matchedCount}/{previewData.parsedCount} matched slots ready to publish
                </Text>

                {previewData.warnings.map((w, idx) => (
                  <Text key={idx} style={[TYPOGRAPHY.caption, { color: '#EA580C' }]}>
                    • {w}
                  </Text>
                ))}

                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, flex: 1 }]}>
                    Replace existing term timetable for all teachers
                  </Text>
                  <Switch value={replaceExisting} onValueChange={setReplaceExisting} />
                </View>

                <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ gap: 6 }}>
                  {previewData.entries.slice(0, 60).map((entry, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.previewRow,
                        {
                          backgroundColor: colors.background,
                          borderColor: entry.matched ? colors.border : '#EA580C',
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                        {entry.className} · {entry.dayOfWeek.slice(0, 3)} P{entry.periodNumber} · {entry.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Teacher: {entry.teacherName}{entry.room ? ` · ${entry.room}` : ''}
                      </Text>
                      {entry.warning ? (
                        <Text style={[TYPOGRAPHY.caption, { color: '#EA580C' }]}>{entry.warning}</Text>
                      ) : null}
                    </View>
                  ))}
                </ScrollView>

                <Pressable
                  disabled={publishing || previewData.matchedCount === 0}
                  onPress={() => void handlePublishPreview()}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: publishing || previewData.matchedCount === 0 ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                    {publishing
                      ? 'Publishing...'
                      : `Publish ${previewData.matchedCount} Slots to All Teachers`}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* REMIND TEACHER MODAL */}
      <Modal
        visible={remindTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRemindTarget(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRemindTarget(null)} />
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Remind · {remindTarget?.teacherName}
              </Text>
              <Pressable onPress={() => setRemindTarget(null)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <TextInput
              value={remindSubject}
              onChangeText={setRemindSubject}
              placeholder="Reminder subject"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={remindMessage}
              onChangeText={setRemindMessage}
              placeholder="Reminder message"
              placeholderTextColor={colors.textSecondary}
              multiline
              numberOfLines={4}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 92,
                  textAlignVertical: 'top',
                },
              ]}
            />

            <Pressable
              disabled={sendingReminder}
              onPress={() => void handleSendReminder()}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primaryButtonBg, opacity: sendingReminder ? 0.6 : 1 },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                {sendingReminder ? 'Sending...' : 'Send Reminder'}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Notifications Modal */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setNotifModalVisible(false)} />
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Target Alerts
              </Text>
              <Pressable onPress={() => setNotifModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {behindItems.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No classes are currently behind weekly exercise targets.
              </Text>
            ) : (
              behindItems.map((item) => (
                <View key={item.targetId} style={[styles.notifRow, { borderTopColor: colors.border }]}>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                    {item.className} · {item.subjectName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {item.teacherName} — {item.actualLogged} of {item.targetCount} exercises ({item.progressPct}%)
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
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
  inner: { width: '100%', maxWidth: 680, gap: SPACING.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  eyebrow: { letterSpacing: 0.8 },
  flex: { flex: 1, gap: 2 },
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
  skeletonStack: { gap: SPACING.sm },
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
  chartHeader: { paddingHorizontal: SPACING.lg, gap: 2 },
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
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  metricCol: { flex: 1, gap: 2, paddingHorizontal: SPACING.xs },
  divider: { width: 1, alignSelf: 'stretch' },
  inlineExpanded: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  inlineClassRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.xs + 2,
    gap: SPACING.sm,
  },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionBlock: { gap: SPACING.xs + 2 },
  quickActionsRow: { flexDirection: 'row', gap: SPACING.sm },
  quickActionBtn: {
    flex: 1,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickActionText: { fontWeight: '600', textAlign: 'center' },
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
  modalCenter: { flexGrow: 1, justifyContent: 'center' },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  chipRow: { gap: SPACING.xs },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  previewRow: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    gap: 2,
  },
  primaryBtn: {
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: 4,
  },
  notifRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: 2,
  },
});
