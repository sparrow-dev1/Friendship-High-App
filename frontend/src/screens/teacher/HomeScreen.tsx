import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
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
import * as Location from 'expo-location';
import { ApiError } from '../../api/client';
import { teacherHodApi } from '../../api/endpoints';
import {
  ClassStudentRow,
  HodDepartmentOverviewResponse,
  TeacherCheckInResponse,
  TeacherTodayResponse,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import {
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueueCount,
} from '../../utils/offlineQueue';

interface TeacherHomeScreenProps {
  onOpenLogExercise: (classId?: number, subjectId?: number) => void;
  onOpenRecordMarks: (classId?: number, subjectId?: number) => void;
  onOpenDeptVerify: () => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function TeacherHomeScreen({
  onOpenLogExercise,
  onOpenRecordMarks,
  onOpenDeptVerify,
}: TeacherHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [segment, setSegment] = useState<'MY_CLASSES' | 'MY_DEPT'>('MY_CLASSES');
  const [notice, setNotice] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [quickChipBusy, setQuickChipBusy] = useState<string | null>(null);

  // Quick Mark Register modal state
  const [regModalVisible, setRegModalVisible] = useState(false);
  const [regClassId, setRegClassId] = useState<number | null>(null);
  const [regClassName, setRegClassName] = useState('');
  const [regStudents, setRegStudents] = useState<ClassStudentRow[]>([]);
  const [regStatuses, setRegStatuses] = useState<Record<number, 'PRESENT' | 'ABSENT'>>({});
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [savingRegister, setSavingRegister] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // H.O.D. Create Dept Term Report modal state
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportRecommendations, setReportRecommendations] = useState('');
  const [savingReport, setSavingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Geofenced Campus GPS Attendance Check-In state
  const [checkingInGps, setCheckingInGps] = useState(false);
  const [localCheckIn, setLocalCheckIn] = useState<TeacherCheckInResponse | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);

  const { data, loading, refreshing, error, refresh } = useApi<{
    today: TeacherTodayResponse;
    dept: HodDepartmentOverviewResponse | null;
    checkin: TeacherCheckInResponse | null;
  }>(async () => {
    const [today, checkin] = await Promise.all([
      teacherHodApi.getTodayTimetable(),
      teacherHodApi.getTodayAttendanceCheckIn().catch(() => null),
    ]);
    let dept: HodDepartmentOverviewResponse | null = null;
    if (today.isHod) {
      try {
        dept = await teacherHodApi.getDepartmentOverview();
      } catch {
        dept = null;
      }
    }
    return { today, dept, checkin };
  }, [], 'teacher-today');

  const today = data?.today ?? null;
  const dept = data?.dept ?? null;
  const checkinStatus = localCheckIn ?? data?.checkin ?? null;

  const handleGpsCheckIn = async () => {
    setCheckingInGps(true);
    setCheckInError(null);
    setLocationDenied(false);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocationDenied(true);
        setCheckInError(
          'GPS permission is required to verify that you are inside your school attendance zone.'
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const res = await teacherHodApi.checkInAttendanceWithGps({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      setLocalCheckIn(res);
      setNotice(res.warning ? `${res.message} (${res.warning})` : res.message);
    } catch (err) {
      setCheckInError(
        err instanceof Error ? err.message : 'Unable to verify GPS attendance check-in.'
      );
    } finally {
      setCheckingInGps(false);
    }
  };
  const isHod = Boolean(today?.isHod);

  const staffName = useMemo(() => {
    const raw = (today?.staffName || user?.fullName || 'Teacher').trim();
    return raw.length > 0 ? raw : 'Teacher';
  }, [today, user]);

  const roleHeader = isHod
    ? `H.O.D. · ${(today?.departmentName || dept?.departmentName || 'DEPARTMENT').toUpperCase()}`
    : 'TEACHER';

  const exercisePct = useMemo(() => {
    if (!today || today.exercisesTargetThisWeek <= 0) return 0;
    return Math.min(
      100,
      Math.round((today.exercisesLoggedThisWeek * 100) / today.exercisesTargetThisWeek)
    );
  }, [today]);

  const exerciseColor = exercisePct >= 70 ? '#16A34A' : '#EA580C';

  const openRegisterModal = async (classId?: number, className?: string) => {
    const fallbackClass =
      today?.currentLesson ?? today?.nextLesson ?? today?.assignedClasses[0] ?? null;
    const targetId = classId ?? fallbackClass?.classId ?? null;
    const targetName = className ?? fallbackClass?.className ?? 'Class';
    if (!targetId) {
      setNotice('No assigned classes found on your timetable yet.');
      return;
    }
    setRegClassId(targetId);
    setRegClassName(targetName);
    setRegError(null);
    setRegModalVisible(true);
    setLoadingStudents(true);
    try {
      const students = await teacherHodApi.getClassStudents(targetId);
      setRegStudents(students);
      const initial: Record<number, 'PRESENT' | 'ABSENT'> = {};
      for (const s of students) {
        initial[s.enrollmentId] = s.todayAttendanceStatus === 'ABSENT' ? 'ABSENT' : 'PRESENT';
      }
      setRegStatuses(initial);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to load students.');
      setRegStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  };

  const handleSyncOffline = async (silent = false) => {
    setSyncingOffline(true);
    try {
      const res = await flushOfflineQueue();
      setOfflineCount(res.remaining);
      if (res.synced > 0) {
        setNotice(`Synced ${res.synced} offline item(s) to the server.`);
        await refresh();
      } else if (!silent && res.remaining > 0) {
        setNotice('Still offline — saved items will sync automatically when signal returns.');
      }
    } finally {
      setSyncingOffline(false);
    }
  };

  useEffect(() => {
    void getOfflineQueueCount().then((c) => {
      setOfflineCount(c);
      if (c > 0) {
        void handleSyncOffline(true);
      }
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void handleSyncOffline(true);
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickLogChip = async (kind: 'EXERCISE' | 'BEHAVIOUR', label: string) => {
    const targetLesson = today?.currentLesson ?? today?.nextLesson ?? null;
    if (!targetLesson) {
      setNotice('No active lesson selected for quick logging.');
      return;
    }
    setQuickChipBusy(label);
    const payload = {
      classId: targetLesson.classId,
      subjectId: targetLesson.subjectId,
      title:
        kind === 'EXERCISE'
          ? `${targetLesson.displayCode} Class Exercise`
          : `Behaviour Note: ${label}`,
      maxScore: 20,
      classComment: kind === 'BEHAVIOUR' ? `Quick conduct tag: ${label}` : 'Quick 1-tap exercise log',
    };
    try {
      const res = await teacherHodApi.logExercise(payload);
      setNotice(
        kind === 'EXERCISE'
          ? `+1 Exercise logged for ${res.className} (${res.weeklyActual}/${res.weeklyTarget} weekly).`
          : `Logged "${label}" for ${res.className}.`
      );
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        const count = await enqueueOfflineAction(kind, `${targetLesson.className}: ${label}`, payload);
        setOfflineCount(count);
        setNotice('Saved offline — will sync automatically when connection returns.');
      } else {
        setNotice(err instanceof Error ? err.message : 'Unable to save quick log.');
      }
    } finally {
      setQuickChipBusy(null);
    }
  };

  const handleSaveRegister = async () => {
    if (!regClassId || regStudents.length === 0) {
      setRegError('No students enrolled in this class.');
      return;
    }
    setSavingRegister(true);
    setRegError(null);
    const payload = {
      classId: regClassId,
      entries: regStudents.map((s) => ({
        enrollmentId: s.enrollmentId,
        status: regStatuses[s.enrollmentId] ?? 'PRESENT',
      })),
    };
    try {
      const res = await teacherHodApi.saveRegister(payload);
      setRegModalVisible(false);
      setNotice(
        `${res.className} register saved: ${res.presentCount} present, ${res.absentCount} absent.`
      );
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        const count = await enqueueOfflineAction('REGISTER', `${regClassName} Daily Register`, payload);
        setOfflineCount(count);
        setRegModalVisible(false);
        setNotice(`${regClassName} register saved offline — will sync automatically.`);
      } else {
        setRegError(err instanceof Error ? err.message : 'Unable to save register.');
      }
    } finally {
      setSavingRegister(false);
    }
  };

  const handleSubmitDeptReport = async () => {
    if (!reportTitle.trim() || !reportSummary.trim()) {
      setReportError('Enter a report title and summary.');
      return;
    }
    setSavingReport(true);
    setReportError(null);
    try {
      const created = await teacherHodApi.createDepartmentReport({
        title: reportTitle.trim(),
        summary: reportSummary.trim(),
        recommendations: reportRecommendations.trim() || undefined,
      });
      setReportModalVisible(false);
      setReportTitle('');
      setReportSummary('');
      setReportRecommendations('');
      setNotice(`Submitted "${created.title}" to Deputy Head & Head.`);
      await refresh();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSavingReport(false);
    }
  };

  const activeLesson = today?.currentLesson ?? today?.nextLesson ?? null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[styles.roleLabel, { color: colors.textSecondary }]}>{roleHeader}</Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {getTimeGreeting()}, {staffName}
            </Text>
          </View>
          <Pressable
            onPress={() => setNotifOpen(true)}
            style={[
              styles.bellBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
            {(today?.nextDue.length ?? 0) > 0 ? (
              <View style={[styles.bellDot, { backgroundColor: colors.primaryColor }]} />
            ) : null}
          </Pressable>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {offlineCount > 0 ? (
          <View
            style={[
              styles.offlineBanner,
              { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
            ]}
          >
            <Ionicons name="cloud-offline-outline" size={16} color="#B45309" />
            <Text style={[TYPOGRAPHY.caption, { color: '#92400E', flex: 1, fontWeight: '600' }]}>
              Saved offline — will sync ({offlineCount} pending)
            </Text>
            <Pressable
              disabled={syncingOffline}
              onPress={() => void handleSyncOffline(false)}
              style={styles.syncNowBtn}
            >
              <Text style={[TYPOGRAPHY.caption, { color: '#92400E', fontWeight: '800' }]}>
                {syncingOffline ? 'Syncing...' : 'Sync Now'}
              </Text>
            </Pressable>
          </View>
        ) : null}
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

        {/* H.O.D. Mutually Exclusive Segmented Toggle */}
        {isHod ? (
          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => setSegment('MY_CLASSES')}
              style={[
                styles.segmentBtn,
                segment === 'MY_CLASSES' && { backgroundColor: colors.primaryButtonBg },
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  {
                    color:
                      segment === 'MY_CLASSES' ? colors.primaryButtonText : colors.textPrimary,
                    fontWeight: '700',
                  },
                ]}
              >
                My Classes
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSegment('MY_DEPT')}
              style={[
                styles.segmentBtn,
                segment === 'MY_DEPT' && { backgroundColor: colors.primaryButtonBg },
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  {
                    color: segment === 'MY_DEPT' ? colors.primaryButtonText : colors.textPrimary,
                    fontWeight: '700',
                  },
                ]}
              >
                My Dept{dept ? ` · ${dept.teachersCount}` : ''}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !today ? (
          <>
            <SkeletonCard height={120} />
            <SkeletonCard height={100} />
            <SkeletonCard height={100} />
          </>
        ) : segment === 'MY_CLASSES' || !isHod ? (
          <>
            {/* CARD 0: Campus GPS Attendance Check-In */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: checkinStatus?.checkedIn ? '#16A34A' : colors.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[styles.cardEyebrow, { color: colors.textSecondary }]}>
                    STAFF CAMPUS ATTENDANCE
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {checkinStatus?.checkedIn ? 'Checked In on Campus' : 'Morning GPS Check-In'}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {checkinStatus?.checkedIn
                      ? `${
                          checkinStatus.checkedInAt
                            ? `Verified at ${new Date(checkinStatus.checkedInAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : 'Verified today'
                        }${
                          checkinStatus.distanceMeters != null
                            ? ` · ${checkinStatus.distanceMeters}m from school center`
                            : ''
                        }`
                      : checkinStatus && !checkinStatus.geofenceConfigured
                        ? 'Campus coordinates not yet configured by admin — tap to check in.'
                        : `Requires foreground GPS within ${checkinStatus?.geofenceRadiusMeters ?? user?.geofenceRadiusMeters ?? 150}m of school.`}
                  </Text>
                </View>

                {checkinStatus?.checkedIn ? (
                  <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
                    <Text style={[styles.pillText, { color: '#16A34A' }]}>Present</Text>
                  </View>
                ) : (
                  <Pressable
                    disabled={checkingInGps}
                    onPress={() => void handleGpsCheckIn()}
                    style={({ pressed }) => [
                      styles.inlineActionBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        marginTop: 0,
                        opacity: checkingInGps || pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="location-outline" size={16} color={colors.primaryButtonText} />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {checkingInGps ? 'Verifying GPS...' : 'Check In'}
                    </Text>
                  </Pressable>
                )}
              </View>

              {checkinStatus?.warning ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.warningText }]}>
                  {checkinStatus.warning}
                </Text>
              ) : null}

              {checkInError ? (
                <View
                  style={[
                    styles.noticeBanner,
                    { backgroundColor: colors.errorBg, borderColor: colors.error },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.error, fontWeight: '600' }]}>
                    {checkInError}
                  </Text>
                  {locationDenied && Platform.OS !== 'web' ? (
                    <Pressable
                      onPress={() => void Linking.openSettings()}
                      style={{ marginTop: 6, alignSelf: 'flex-start' }}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryColor, fontWeight: '700' },
                        ]}
                      >
                        Open Device Settings →
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* CARD 1: Now & Next Lesson */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.cardEyebrow, { color: colors.textSecondary }]}>
                  {today?.currentLesson
                    ? 'NOW TEACHING'
                    : today?.isWeekend
                      ? 'NEXT SCHOOL DAY (MON)'
                      : 'NEXT LESSON'}
                </Text>
                {today?.minutesUntilNext ? (
                  <View style={[styles.pillBadge, { backgroundColor: colors.primaryTintBg }]}>
                    <Text style={[styles.pillText, { color: colors.primaryColor }]}>
                      In {today.minutesUntilNext} min
                    </Text>
                  </View>
                ) : today?.currentLesson ? (
                  <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
                    <Text style={[styles.pillText, { color: '#16A34A' }]}>In Progress</Text>
                  </View>
                ) : null}
              </View>

              {activeLesson ? (
                <>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {activeLesson.className} · {activeLesson.displayCode}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {activeLesson.subjectName} · P{activeLesson.periodNumber} (
                    {activeLesson.startTime}–{activeLesson.endTime})
                    {activeLesson.room ? ` · ${activeLesson.room}` : ''}
                  </Text>
                  {today?.currentLesson && today?.nextLesson ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Next: {today.nextLesson.className} ({today.nextLesson.displayCode}) at{' '}
                      {today.nextLesson.startTime}
                    </Text>
                  ) : null}
                  <Pressable
                    onPress={() => void openRegisterModal(activeLesson.classId, activeLesson.className)}
                    style={[styles.inlineActionBtn, { backgroundColor: colors.primaryButtonBg }]}
                  >
                    <Ionicons
                      name={activeLesson.registerMarkedToday ? 'checkmark-circle' : 'checkbox-outline'}
                      size={16}
                      color={colors.primaryButtonText}
                    />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {activeLesson.registerMarkedToday ? 'Update Register' : 'Mark Register'}
                    </Text>
                  </Pressable>

                  {/* 1-Tap Exercise & Behaviour Chips */}
                  <View style={styles.quickChipsWrap}>
                    <Pressable
                      disabled={quickChipBusy !== null}
                      onPress={() => void handleQuickLogChip('EXERCISE', '+1 Exercise')}
                      style={[
                        styles.quickTagChip,
                        {
                          backgroundColor: colors.background,
                          borderColor: '#16A34A',
                          opacity: quickChipBusy === '+1 Exercise' ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.quickTagText, { color: '#16A34A' }]}>
                        {quickChipBusy === '+1 Exercise' ? 'Saving...' : '+1 Exercise Logged'}
                      </Text>
                    </Pressable>
                    {(['Well Done', 'Late', 'Disruptive'] as const).map((tag) => (
                      <Pressable
                        key={tag}
                        disabled={quickChipBusy !== null}
                        onPress={() => void handleQuickLogChip('BEHAVIOUR', tag)}
                        style={[
                          styles.quickTagChip,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                            opacity: quickChipBusy === tag ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.quickTagText, { color: colors.textPrimary }]}>
                          {quickChipBusy === tag ? '...' : tag}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No remaining lessons scheduled for {today?.todayDayOfWeek.slice(0, 3) ?? 'today'}.
                </Text>
              )}
            </View>

            {/* CARD 2: Today's Progress */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Today&apos;s Progress
              </Text>
              <View style={styles.splitRow}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Registers Marked
                  </Text>
                  <Text style={[styles.bigStat, { color: colors.textPrimary }]}>
                    {today?.registersMarkedToday ?? 0} / {today?.totalAssignedClasses ?? 0}
                  </Text>
                </View>
                <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Exercises (Weekly Target)
                  </Text>
                  <Text style={[styles.bigStat, { color: exerciseColor }]}>
                    {today?.exercisesLoggedThisWeek ?? 0} / {today?.exercisesTargetThisWeek ?? 0}
                  </Text>
                </View>
              </View>
            </View>

            {/* CARD 3: Next Due */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Next Due
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {today?.nextDue.length ?? 0} items
                </Text>
              </View>
              {!today || today.nextDue.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: '#16A34A', fontWeight: '600' }]}>
                  All registers and weekly exercise targets are up to date.
                </Text>
              ) : (
                today.nextDue.slice(0, 3).map((item, idx) => (
                  <Pressable
                    key={`${item.type}-${item.classId}-${item.subjectId}-${idx}`}
                    onPress={() => {
                      if (item.type === 'REGISTER') {
                        void openRegisterModal(item.classId, item.title.replace(' Register', ''));
                      } else {
                        onOpenLogExercise(item.classId, item.subjectId);
                      }
                    }}
                    style={[
                      styles.dueRow,
                      { borderTopColor: colors.border, borderTopWidth: idx === 0 ? 0 : 1 },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                        {item.title}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {item.subtitle}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                  </Pressable>
                ))
              )}
            </View>

            {/* 3 RED QUICK ACTIONS */}
            <View style={styles.quickRow}>
              <Pressable
                onPress={() => void openRegisterModal()}
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="checkbox-outline" size={18} color={colors.primaryButtonText} />
                <Text
                  style={[styles.quickBtnText, { color: colors.primaryButtonText }]}
                  numberOfLines={1}
                >
                  Mark Register
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onOpenLogExercise()}
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="document-text-outline" size={18} color={colors.primaryButtonText} />
                <Text
                  style={[styles.quickBtnText, { color: colors.primaryButtonText }]}
                  numberOfLines={1}
                >
                  Log Exercise
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onOpenRecordMarks()}
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="create-outline" size={18} color={colors.primaryButtonText} />
                <Text
                  style={[styles.quickBtnText, { color: colors.primaryButtonText }]}
                  numberOfLines={1}
                >
                  Record Marks
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          /* H.O.D. ONLY: MY DEPT VIEW */
          <>
            {!dept ? (
              <EmptyState
                icon="briefcase-outline"
                title="Department overview unavailable"
                description="Ask the Head, Deputy Head, or Senior Master to link your department."
              />
            ) : (
              <>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {dept.departmentName} Department · {dept.termName}
                  </Text>
                  <View style={styles.deptStatsGrid}>
                    <View style={styles.deptStatCell}>
                      <Text style={[styles.bigStat, { color: colors.textPrimary }]}>
                        {dept.deptRegisterCompletionPct}%
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Registers ({dept.deptRegistersMarkedToday}/{dept.deptTotalClasses})
                      </Text>
                    </View>
                    <View style={styles.deptStatCell}>
                      <Text style={[styles.bigStat, { color: colors.textPrimary }]}>
                        {dept.deptMarksSubmittedCount}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Marks Sheets
                      </Text>
                    </View>
                    <View style={styles.deptStatCell}>
                      <Text
                        style={[
                          styles.bigStat,
                          { color: dept.deptExerciseProgressPct >= 70 ? '#16A34A' : '#EA580C' },
                        ]}
                      >
                        {dept.deptExerciseProgressPct}%
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Exercises
                      </Text>
                    </View>
                  </View>
                </View>

                <Pressable
                  onPress={() => {
                    setReportError(null);
                    setReportTitle(`${dept.departmentName} ${dept.termName} Report`);
                    setReportModalVisible(true);
                  }}
                  style={[styles.primaryFullBtn, { backgroundColor: colors.primaryButtonBg }]}
                >
                  <Ionicons name="document-attach-outline" size={18} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.primaryButtonText, fontWeight: '700' },
                    ]}
                  >
                    Create Dept Term Report
                  </Text>
                </Pressable>

                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Department Teachers ({dept.teachers.length})
                </Text>

                {dept.teachers.map((t) => (
                  <View
                    key={t.teacherUserId}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                          {t.fullName}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          Registers {t.registersMarkedToday}/{t.assignedClassesCount} · Marks{' '}
                          {t.marksAssessmentsSubmitted} · Exercises {t.exercisesLoggedWeek}/
                          {t.exercisesTargetWeek} ({t.exerciseProgressPct}%)
                        </Text>
                      </View>
                    </View>
                    <View style={styles.teacherActionRow}>
                      <Pressable
                        onPress={() =>
                          setNotice(`Reminder queued for ${t.fullName} (${dept.departmentName}).`)
                        }
                        style={[
                          styles.smallOutlineBtn,
                          { borderColor: colors.border, backgroundColor: colors.background },
                        ]}
                      >
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                          Remind
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={onOpenDeptVerify}
                        style={[styles.smallRedBtn, { backgroundColor: colors.primaryButtonBg }]}
                      >
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '700' },
                          ]}
                        >
                          Verify Marks
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </View>

      {/* MARK REGISTER MODAL */}
      <Modal
        visible={regModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRegModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRegModalVisible(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Daily Register · {regClassName}
              </Text>
              <Pressable onPress={() => setRegModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {regError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{regError}</Text>
              ) : null}
              {loadingStudents ? (
                <SkeletonCard height={100} />
              ) : regStudents.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No enrolled students found for this class.
                </Text>
              ) : (
                regStudents.map((s) => {
                  const status = regStatuses[s.enrollmentId] ?? 'PRESENT';
                  const present = status === 'PRESENT';
                  return (
                    <Pressable
                      key={s.enrollmentId}
                      onPress={() =>
                        setRegStatuses((prev) => ({
                          ...prev,
                          [s.enrollmentId]: present ? 'ABSENT' : 'PRESENT',
                        }))
                      }
                      style={[
                        styles.studentRegRow,
                        { borderColor: colors.border, backgroundColor: colors.background },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                          {s.fullName}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          {s.admissionNumber}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: present ? '#DCFCE7' : '#FEE2E2' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: present ? '#16A34A' : '#DC2626' },
                          ]}
                        >
                          {present ? 'Present' : 'Absent'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
              <Pressable
                disabled={savingRegister || regStudents.length === 0}
                onPress={() => void handleSaveRegister()}
                style={[
                  styles.primaryFullBtn,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: savingRegister || regStudents.length === 0 ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {savingRegister ? 'Saving Register...' : 'Save Daily Register'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* H.O.D. CREATE DEPARTMENT REPORT MODAL */}
      <Modal
        visible={reportModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setReportModalVisible(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Submit Dept Term Report
              </Text>
              <Pressable onPress={() => setReportModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {reportError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{reportError}</Text>
              ) : null}
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Report Title</Text>
              <TextInput
                value={reportTitle}
                onChangeText={setReportTitle}
                placeholder="e.g. Sciences Term 1 Performance Report"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Performance &amp; Syllabus Summary
              </Text>
              <TextInput
                value={reportSummary}
                onChangeText={setReportSummary}
                placeholder="Pass rates, register compliance, exercise target progress..."
                placeholderTextColor={colors.textSecondary}
                multiline
                numberOfLines={4}
                style={[
                  styles.textArea,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Recommendations for Deputy Head &amp; Head (optional)
              </Text>
              <TextInput
                value={reportRecommendations}
                onChangeText={setReportRecommendations}
                placeholder="Lab equipment, remedial classes, staffing needs..."
                placeholderTextColor={colors.textSecondary}
                multiline
                numberOfLines={3}
                style={[
                  styles.textArea,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />
              <Pressable
                disabled={savingReport}
                onPress={() => void handleSubmitDeptReport()}
                style={[
                  styles.primaryFullBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingReport ? 0.6 : 1 },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {savingReport ? 'Submitting...' : 'Submit to Deputy Head & Head'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* NOTIFICATIONS MODAL */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setNotifOpen(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Reminders &amp; Due Items
              </Text>
              <Pressable onPress={() => setNotifOpen(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll}>
              {!today || today.nextDue.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No pending reminders right now.
                </Text>
              ) : (
                today.nextDue.map((item, idx) => (
                  <View
                    key={`notif-${idx}`}
                    style={[styles.dueRow, { borderTopColor: colors.border, borderTopWidth: idx ? 1 : 0 }]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                        {item.title}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  inner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  flex: { flex: 1 },
  roleLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  syncNowBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  quickChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  quickTagChip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickTagText: {
    fontSize: 11,
    fontWeight: '700',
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 8,
  },
  cardEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADII.md,
    marginTop: 4,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 2,
  },
  verticalDivider: {
    width: 1,
    height: 40,
  },
  bigStat: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 8,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: RADII.md,
    gap: 4,
  },
  quickBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deptStatsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  deptStatCell: {
    flex: 1,
    alignItems: 'center',
  },
  primaryFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
  teacherActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  smallOutlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 8,
    alignItems: 'center',
  },
  smallRedBtn: {
    flex: 1,
    borderRadius: RADII.md,
    paddingVertical: 8,
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '84%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  modalScroll: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  studentRegRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
