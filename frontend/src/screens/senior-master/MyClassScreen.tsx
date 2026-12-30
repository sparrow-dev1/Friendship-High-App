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
import * as Location from 'expo-location';
import { teacherHodApi } from '../../api/endpoints';
import {
  ClassStudentRow,
  TeacherCheckInResponse,
  TeacherMyClassesResponse,
} from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { TeacherMarksMode, TeacherMarksScreen } from '../teacher/MarksScreen';

export function MyClassScreen() {
  const { colors } = useTheme();
  const [notice, setNotice] = useState<string | null>(null);

  // Geofenced GPS Check-In state
  const [checkingInGps, setCheckingInGps] = useState(false);
  const [localCheckIn, setLocalCheckIn] = useState<TeacherCheckInResponse | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  // Mark Register modal state
  const [regModalVisible, setRegModalVisible] = useState(false);
  const [regClassId, setRegClassId] = useState<number | null>(null);
  const [regClassName, setRegClassName] = useState('');
  const [regStudents, setRegStudents] = useState<ClassStudentRow[]>([]);
  const [regStatuses, setRegStatuses] = useState<Record<number, 'PRESENT' | 'ABSENT'>>({});
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [savingRegister, setSavingRegister] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Inline Marks / Exercise Logging sub-screen
  const [marksSubView, setMarksSubView] = useState<{
    mode: TeacherMarksMode;
    classId?: number;
    subjectId?: number;
  } | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi<{
    myClasses: TeacherMyClassesResponse;
    checkin: TeacherCheckInResponse | null;
  }>(
    async () => {
      const [myClasses, checkin] = await Promise.all([
        teacherHodApi.getMyClasses(),
        teacherHodApi.getTodayAttendanceCheckIn().catch(() => null),
      ]);
      return { myClasses, checkin };
    },
    [],
    'senior-master-my-class'
  );

  const homeroomClasses = data?.myClasses.homeroomClasses ?? [];
  const assignedSubjects = data?.myClasses.assignedSubjects ?? [];
  const checkinStatus = localCheckIn ?? data?.checkin ?? null;

  const handleGpsCheckIn = async () => {
    setCheckingInGps(true);
    setCheckInError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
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

  const openRegisterModal = async (classId: number, className: string) => {
    setRegClassId(classId);
    setRegClassName(className);
    setRegModalVisible(true);
    setRegError(null);
    setLoadingStudents(true);
    try {
      const students = await teacherHodApi.getClassStudents(classId);
      setRegStudents(students);
      const initial: Record<number, 'PRESENT' | 'ABSENT'> = {};
      students.forEach((s) => {
        initial[s.enrollmentId] = s.todayAttendanceStatus === 'ABSENT' ? 'ABSENT' : 'PRESENT';
      });
      setRegStatuses(initial);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to load class students.');
    } finally {
      setLoadingStudents(false);
    }
  };

  const handleSaveRegister = async () => {
    if (!regClassId || regStudents.length === 0) return;
    setSavingRegister(true);
    setRegError(null);
    try {
      const entries = regStudents.map((s) => ({
        enrollmentId: s.enrollmentId,
        status: regStatuses[s.enrollmentId] ?? 'PRESENT',
      }));
      const res = await teacherHodApi.saveRegister({
        classId: regClassId,
        entries,
      });
      setNotice(
        `Saved ${regClassName} register: ${res.presentCount} present, ${res.absentCount} absent.`
      );
      setRegModalVisible(false);
      await refresh();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to save register.');
    } finally {
      setSavingRegister(false);
    }
  };

  if (marksSubView) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Pressable
          onPress={() => {
            setMarksSubView(null);
            void refresh();
          }}
          style={[
            styles.backBanner,
            { borderBottomColor: colors.border, backgroundColor: colors.card },
          ]}
        >
          <Ionicons name="arrow-back" size={18} color={colors.primaryColor} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
            Back to My Class
          </Text>
        </Pressable>
        <TeacherMarksScreen
          initialMode={marksSubView.mode}
          initialClassId={marksSubView.classId}
          initialSubjectId={marksSubView.subjectId}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <View>
          <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
            OWN TEACHING DUTIES
          </Text>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>My Class</Text>
        </View>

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

        {/* 1. Geofenced Campus GPS Attendance Check-In */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
                STAFF CAMPUS ATTENDANCE
              </Text>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {checkinStatus?.checkedIn ? 'Checked In Today' : 'GPS Attendance Check-In'}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {checkinStatus?.checkedIn
                  ? `Verified${
                      checkinStatus.distanceMeters != null
                        ? ` (${checkinStatus.distanceMeters}m from campus)`
                        : ''
                    }`
                  : `Verify location within ${checkinStatus?.geofenceRadiusMeters ?? 150}m of school campus`}
              </Text>
            </View>
            <Pressable
              disabled={checkingInGps || Boolean(checkinStatus?.checkedIn)}
              onPress={() => void handleGpsCheckIn()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: checkinStatus?.checkedIn
                    ? '#16A34A'
                    : colors.primaryButtonBg,
                  opacity: checkingInGps ? 0.65 : 1,
                },
              ]}
            >
              <Ionicons
                name={checkinStatus?.checkedIn ? 'checkmark-circle' : 'location-outline'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                {checkingInGps
                  ? 'Checking...'
                  : checkinStatus?.checkedIn
                    ? 'Checked In'
                    : 'Check In'}
              </Text>
            </Pressable>
          </View>

          {checkInError ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{checkInError}</Text>
          ) : null}
        </View>

        {loading && !data ? (
          <SkeletonCard height={120} />
        ) : (
          <>
            {/* SECTION 1: My Homeroom Class (Daily Register) */}
            {homeroomClasses.length > 0 ? (
              <View style={styles.stack}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  My Homeroom Class (Daily Register)
                </Text>
                {homeroomClasses.map((hr) => (
                  <View
                    key={hr.classId}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                          {hr.className}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          {hr.studentCount} student{hr.studentCount === 1 ? '' : 's'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: hr.registerMarkedToday ? '#DCFCE7' : colors.pillBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            {
                              color: hr.registerMarkedToday ? '#16A34A' : colors.pillText,
                            },
                          ]}
                        >
                          {hr.registerMarkedToday ? 'Register Completed' : 'Register Pending'}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => void openRegisterModal(hr.classId, hr.className)}
                      style={[
                        styles.outlineBtn,
                        { borderColor: colors.primaryColor },
                      ]}
                    >
                      <Ionicons
                        name="checkbox-outline"
                        size={15}
                        color={colors.primaryColor}
                      />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryColor, fontWeight: '700' },
                        ]}
                      >
                        Mark Register
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {/* SECTION 2: My Assigned Subjects (ONLY explicitly assigned subjects) */}
            <View style={styles.stack}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                My Assigned Subjects ({assignedSubjects.length})
              </Text>

              {assignedSubjects.length === 0 ? (
                <EmptyState
                  icon="book-outline"
                  title="No subjects assigned to you yet."
                  description="Only subjects explicitly assigned to you will appear here."
                />
              ) : (
                assignedSubjects.map((sub) => (
                  <View
                    key={`${sub.classId}-${sub.subjectId}`}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                        {sub.className} · {sub.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {sub.studentCount} students · Weekly Exercises: {sub.exercisesLoggedWeek}/
                        {sub.exercisesTargetWeek}
                      </Text>
                    </View>

                    <View style={styles.actionRow}>
                      <Pressable
                        onPress={() =>
                          setMarksSubView({
                            mode: 'EXERCISE',
                            classId: sub.classId,
                            subjectId: sub.subjectId,
                          })
                        }
                        style={[
                          styles.primaryBtn,
                          { backgroundColor: colors.primaryButtonBg, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="create-outline"
                          size={15}
                          color={colors.primaryButtonText}
                        />
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '700' },
                          ]}
                        >
                          Log Exercise
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          setMarksSubView({
                            mode: 'MARKS',
                            classId: sub.classId,
                            subjectId: sub.subjectId,
                          })
                        }
                        style={[
                          styles.primaryBtn,
                          { backgroundColor: colors.primaryButtonBg, flex: 1 },
                        ]}
                      >
                        <Ionicons
                          name="ribbon-outline"
                          size={15}
                          color={colors.primaryButtonText}
                        />
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '700' },
                          ]}
                        >
                          Marks
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </View>

      {/* Mark Register Modal */}
      <Modal
        visible={regModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRegModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRegModalVisible(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Daily Register · {regClassName}
              </Text>
              <Pressable onPress={() => setRegModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {regError ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{regError}</Text>
            ) : null}

            {loadingStudents ? (
              <SkeletonCard height={100} />
            ) : regStudents.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No enrolled students found in this class.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 6 }}>
                {regStudents.map((st) => {
                  const status = regStatuses[st.enrollmentId] ?? 'PRESENT';
                  const isPresent = status === 'PRESENT';
                  return (
                    <Pressable
                      key={st.enrollmentId}
                      onPress={() =>
                        setRegStatuses((prev) => ({
                          ...prev,
                          [st.enrollmentId]: isPresent ? 'ABSENT' : 'PRESENT',
                        }))
                      }
                      style={[
                        styles.studentRow,
                        {
                          backgroundColor: colors.background,
                          borderColor: isPresent ? '#16A34A' : '#DC2626',
                        },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, flex: 1 }]}>
                        {st.fullName}
                      </Text>
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          {
                            color: isPresent ? '#16A34A' : '#DC2626',
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {status}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <Pressable
              disabled={savingRegister || regStudents.length === 0}
              onPress={() => void handleSaveRegister()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.primaryButtonBg,
                  opacity: savingRegister || regStudents.length === 0 ? 0.6 : 1,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                {savingRegister ? 'Saving Register...' : 'Save Register'}
              </Text>
            </Pressable>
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
  inner: {
    width: '100%',
    maxWidth: 680,
    gap: SPACING.md,
  },
  eyebrow: { letterSpacing: 0.8 },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  backBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: 1,
  },
  stack: { gap: SPACING.md },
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
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.xs + 2,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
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
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
});
