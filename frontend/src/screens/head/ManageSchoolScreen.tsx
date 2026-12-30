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
import * as DocumentPicker from 'expo-document-picker';
import { academicsApi, headApi, seniorMasterApi, teacherHodApi } from '../../api/endpoints';
import {
  DepartmentItem,
  ExerciseTargetResponse,
  LateMarksFollowUpItem,
  ManagedClassItem,
  ManagedTermItem,
  SchoolTargetsOverviewResponse,
  StaffMemberResponse,
  SubjectResponse,
  TeacherOptionItem,
  TimetableSlotResponse,
  TimetableUploadPreviewResponse,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { isHeadRole } from '../../auth/roleTabs';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

export type ManageSchoolSection =
  | 'TERMS'
  | 'CLASSES'
  | 'DEPARTMENTS'
  | 'TIMETABLES'
  | 'TARGETS'
  | 'LATE_MARKS';

interface ManageSchoolScreenProps {
  initialSection?: ManageSchoolSection;
}

const SECTIONS: { key: ManageSchoolSection; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'TERMS', label: 'Terms', icon: 'calendar-outline' },
  { key: 'CLASSES', label: 'Classes', icon: 'grid-outline' },
  { key: 'DEPARTMENTS', label: 'Departments', icon: 'layers-outline' },
  { key: 'TIMETABLES', label: 'Timetables', icon: 'time-outline' },
  { key: 'TARGETS', label: 'Targets', icon: 'ribbon-outline' },
  { key: 'LATE_MARKS', label: 'Late Marks', icon: 'alert-circle-outline' },
];

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;

export function ManageSchoolScreen({ initialSection = 'TERMS' }: ManageSchoolScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const actorIsHead = isHeadRole(user?.primaryRole);

  const [section, setSection] = useState<ManageSchoolSection>(initialSection);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Terms modal state
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [termName, setTermName] = useState('Term 1');
  const [termStart, setTermStart] = useState(`${new Date().getFullYear()}-01-12`);
  const [termEnd, setTermEnd] = useState(`${new Date().getFullYear()}-04-10`);
  const [termCurrent, setTermCurrent] = useState(true);
  const [savingTerm, setSavingTerm] = useState(false);

  // Classes modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [formLevel, setFormLevel] = useState('1');
  const [streamName, setStreamName] = useState('A');
  const [classDisplayName, setClassDisplayName] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  // Departments modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptHodId, setDeptHodId] = useState<number | null>(null);
  const [savingDept, setSavingDept] = useState(false);
  const [assignHodDept, setAssignHodDept] = useState<DepartmentItem | null>(null);

  // Assign Class & Timetable state
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [assignSubjectId, setAssignSubjectId] = useState<number | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState<number | null>(null);
  const [slotDay, setSlotDay] = useState<string>('MONDAY');
  const [slotPeriod, setSlotPeriod] = useState('1');
  const [slotRoom, setSlotRoom] = useState('');
  const [savingTimetable, setSavingTimetable] = useState(false);

  // Add Subject modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectDept, setNewSubjectDept] = useState('');
  const [savingSubject, setSavingSubject] = useState(false);

  // Timetable PDF Upload & Preview state
  const [uploadingTimetablePdf, setUploadingTimetablePdf] = useState(false);
  const [timetablePreview, setTimetablePreview] =
    useState<TimetableUploadPreviewResponse | null>(null);
  const [publishingTimetable, setPublishingTimetable] = useState(false);

  // Exercise Mark Targets (Weekly / Monthly / Termly) + School Thresholds state
  const [exTargetClassId, setExTargetClassId] = useState<number | null>(null);
  const [exTargetSubjectId, setExTargetSubjectId] = useState<number | null>(null);
  const [editingExTargetId, setEditingExTargetId] = useState<number | null>(null);
  const [weeklyTargetInput, setWeeklyTargetInput] = useState('3');
  const [monthlyTargetInput, setMonthlyTargetInput] = useState('12');
  const [termlyTargetInput, setTermlyTargetInput] = useState('36');
  const [savingExerciseTarget, setSavingExerciseTarget] = useState(false);

  const [targetClassId, setTargetClassId] = useState<number | null>(null);
  const [passTargetInput, setPassTargetInput] = useState('70');
  const [attTargetInput, setAttTargetInput] = useState('90');
  const [exTargetInput, setExTargetInput] = useState('80');
  const [savingTargets, setSavingTargets] = useState(false);

  const { data, loading, refreshing, error, refresh } = useApi<{
    terms: ManagedTermItem[];
    classes: ManagedClassItem[];
    departments: DepartmentItem[];
    subjects: SubjectResponse[];
    teachers: TeacherOptionItem[];
    staff: StaffMemberResponse[];
    timetable: TimetableSlotResponse[];
    exerciseTargets: ExerciseTargetResponse[];
    targets: SchoolTargetsOverviewResponse;
    lateMarks: LateMarksFollowUpItem[];
  }>(
    async () => {
      const [
        terms,
        classes,
        departments,
        subjects,
        teachers,
        staff,
        timetable,
        exerciseTargets,
        targets,
        lateMarks,
      ] = await Promise.all([
        headApi.listManagedTerms(),
        seniorMasterApi.listManagedClasses(),
        teacherHodApi.listDepartments(),
        academicsApi.getSubjects(true),
        seniorMasterApi.listTeachers(),
        headApi.listStaff(),
        seniorMasterApi.listTimetable(),
        seniorMasterApi.listTargets(),
        headApi.getSchoolTargets(),
        headApi.getLateMarksFollowUps(),
      ]);
      return {
        terms,
        classes,
        departments,
        subjects,
        teachers,
        staff,
        timetable,
        exerciseTargets,
        targets,
        lateMarks,
      };
    },
    [],
    'head-manage-school'
  );

  const activeClassId = selectedClassId ?? data?.classes[0]?.id ?? null;
  const activeSubjectId = assignSubjectId ?? data?.subjects[0]?.id ?? null;
  const activeTeacherId = assignTeacherId ?? data?.teachers[0]?.userId ?? null;
  const activeExClassId = exTargetClassId ?? data?.classes[0]?.id ?? null;
  const activeExSubjectId = exTargetSubjectId ?? data?.subjects[0]?.id ?? null;

  const classTimetable = useMemo(() => {
    if (!activeClassId) return [];
    return (data?.timetable ?? []).filter((slot) => slot.classId === activeClassId);
  }, [data?.timetable, activeClassId]);

  const selectedManagedClass = useMemo(
    () => (data?.classes ?? []).find((c) => c.id === activeClassId) ?? null,
    [data?.classes, activeClassId]
  );

  const handleCreateTerm = async () => {
    if (!termName.trim() || !termStart.trim() || !termEnd.trim()) {
      setActionError('Enter term name, start date, and end date (YYYY-MM-DD).');
      return;
    }
    setSavingTerm(true);
    setActionError(null);
    try {
      const created = await headApi.createManagedTerm({
        name: termName.trim(),
        startDate: termStart.trim(),
        endDate: termEnd.trim(),
        current: termCurrent,
      });
      setNotice(`Saved ${created.name} (${created.startDate} – ${created.endDate}).`);
      setTermModalOpen(false);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create term.');
    } finally {
      setSavingTerm(false);
    }
  };

  const handleActivateTerm = async (term: ManagedTermItem) => {
    setActionError(null);
    try {
      await headApi.activateManagedTerm(term.id);
      setNotice(`${term.name} is now the active term.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to activate term.');
    }
  };

  const handleToggleTermLock = async (term: ManagedTermItem) => {
    if (!actorIsHead) return;
    setActionError(null);
    try {
      const updated = await headApi.toggleTermLock(term.id, !term.locked);
      setNotice(updated.locked ? `${updated.name} locked and closed.` : `${updated.name} unlocked.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update term lock.');
    }
  };

  const handleCreateClass = async () => {
    const level = Number.parseInt(formLevel, 10);
    if (!Number.isFinite(level) || level < 1 || level > 7) {
      setActionError('Enter a valid Form / Grade level (1–7).');
      return;
    }
    if (!streamName.trim()) {
      setActionError('Enter a stream or initial (e.g. A, Sciences, Red).');
      return;
    }
    setSavingClass(true);
    setActionError(null);
    try {
      const created = await seniorMasterApi.createClass({
        formLevel: level,
        streamName: streamName.trim(),
        displayName: classDisplayName.trim() || `${level} ${streamName.trim()}`,
        capacity: 40,
        active: true,
      });
      setNotice(`Created class ${created.displayName}.`);
      setClassModalOpen(false);
      setClassDisplayName('');
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create class.');
    } finally {
      setSavingClass(false);
    }
  };

  const handleCreateDepartment = async () => {
    if (!deptName.trim()) {
      setActionError('Enter a department name.');
      return;
    }
    setSavingDept(true);
    setActionError(null);
    try {
      const created = await teacherHodApi.createDepartment({
        name: deptName.trim(),
        hodUserId: deptHodId ?? undefined,
      });
      setNotice(
        `Created department ${created.name}${created.hodName ? ` (HOD: ${created.hodName})` : ''}.`
      );
      setDeptModalOpen(false);
      setDeptName('');
      setDeptHodId(null);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create department.');
    } finally {
      setSavingDept(false);
    }
  };

  const handleAssignHod = async (dept: DepartmentItem, staffUserId: number) => {
    setActionError(null);
    try {
      const res = await teacherHodApi.assignHod(staffUserId, {
        departmentId: dept.id,
        isHod: true,
      });
      setNotice(`Assigned ${res.fullName} as HOD for ${res.departmentName}.`);
      setAssignHodDept(null);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to assign HOD.');
    }
  };

  const handleAssignSubjectTeacher = async () => {
    if (!activeClassId || !activeSubjectId || !activeTeacherId) {
      setActionError('Select a class, subject, and teacher.');
      return;
    }
    setSavingTimetable(true);
    setActionError(null);
    try {
      const res = await seniorMasterApi.assignSubjectTeacher(activeClassId, {
        subjectId: activeSubjectId,
        teacherUserId: activeTeacherId,
      });
      setNotice(`Assigned ${res.teacherName} to ${res.subjectName}.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to assign teacher.');
    } finally {
      setSavingTimetable(false);
    }
  };

  const handleAddTimetableSlot = async () => {
    if (!activeClassId || !activeSubjectId || !activeTeacherId) {
      setActionError('Select a class, subject, and teacher.');
      return;
    }
    const period = Math.max(1, Math.min(10, Number.parseInt(slotPeriod, 10) || 1));
    setSavingTimetable(true);
    setActionError(null);
    try {
      const saved = await seniorMasterApi.createTimetableSlot({
        classId: activeClassId,
        subjectId: activeSubjectId,
        teacherId: activeTeacherId,
        dayOfWeek: slotDay,
        periodNumber: period,
        room: slotRoom.trim() || undefined,
      });
      setNotice(`Saved ${saved.dayOfWeek} Period ${saved.periodNumber} (${saved.subjectName}).`);
      setSlotRoom('');
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    } finally {
      setSavingTimetable(false);
    }
  };

  const handleCreateSubject = async () => {
    const trimmedName = newSubjectName.trim();
    if (!trimmedName) {
      setActionError('Enter a subject name (e.g. Mathematics, Biology).');
      return;
    }
    const derivedCode =
      newSubjectCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') ||
      trimmedName
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6);
    if (!derivedCode) {
      setActionError('Enter a short subject code (e.g. MATH).');
      return;
    }
    setSavingSubject(true);
    setActionError(null);
    try {
      const created = await academicsApi.createSubject({
        code: derivedCode,
        name: trimmedName,
        department: newSubjectDept.trim() || undefined,
      });
      setAssignSubjectId(created.id);
      setExTargetSubjectId(created.id);
      setNewSubjectName('');
      setNewSubjectCode('');
      setNewSubjectDept('');
      setSubjectModalOpen(false);
      setNotice(`Added subject ${created.name} (${created.code}).`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create subject.');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleUploadTimetablePdf = async () => {
    setActionError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'image/*',
        ],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      setUploadingTimetablePdf(true);
      const preview = await seniorMasterApi.uploadTimetable({
        uri: asset.uri,
        name: asset.name || 'timetable.pdf',
        type: asset.mimeType || 'application/pdf',
      });
      setTimetablePreview(preview);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to read and parse timetable PDF.'
      );
    } finally {
      setUploadingTimetablePdf(false);
    }
  };

  const handlePublishTimetablePdf = async () => {
    if (!timetablePreview) return;
    const validEntries = timetablePreview.entries.filter(
      (e) => e.matched && e.classId && e.subjectId
    );
    if (validEntries.length === 0) {
      setActionError('No matched class & subject slots found in the uploaded timetable.');
      return;
    }
    setPublishingTimetable(true);
    setActionError(null);
    try {
      const res = await seniorMasterApi.publishTimetable({
        replaceExisting: true,
        entries: validEntries.map((e) => ({
          classId: e.classId as number,
          subjectId: e.subjectId as number,
          secondarySubjectId: e.secondarySubjectId ?? null,
          teacherId: e.teacherId ?? undefined,
          dayOfWeek: e.dayOfWeek,
          periodNumber: e.periodNumber,
          room: e.room ?? undefined,
        })),
      });
      setNotice(
        `Implemented ${res.publishedCount} timetable slot(s) from ${timetablePreview.fileName}${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
        }.`
      );
      setTimetablePreview(null);
      await refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to implement parsed timetable.'
      );
    } finally {
      setPublishingTimetable(false);
    }
  };

  const handleSaveExerciseTarget = async () => {
    if (!activeExClassId || !activeExSubjectId) {
      setActionError('Select both a class and a subject for the exercise target.');
      return;
    }
    const weekly = Number.parseInt(weeklyTargetInput.trim(), 10);
    const monthly = Number.parseInt(monthlyTargetInput.trim(), 10);
    const termly = Number.parseInt(termlyTargetInput.trim(), 10);
    if (!Number.isFinite(weekly) || weekly <= 0) {
      setActionError('Enter a valid positive weekly exercise target.');
      return;
    }
    const payload = {
      classId: activeExClassId,
      subjectId: activeExSubjectId,
      weeklyTarget: weekly,
      monthlyTarget: Number.isFinite(monthly) && monthly >= weekly ? monthly : weekly * 4,
      termlyTarget: Number.isFinite(termly) && termly >= weekly ? termly : weekly * 12,
    };
    setSavingExerciseTarget(true);
    setActionError(null);
    try {
      const saved = editingExTargetId
        ? await seniorMasterApi.updateTarget(editingExTargetId, payload)
        : await seniorMasterApi.createTarget(payload);
      setEditingExTargetId(null);
      setNotice(
        `Saved exercise marks target for ${saved.className} · ${saved.subjectName}: ${saved.weeklyTarget}/wk · ${saved.monthlyTarget}/mo · ${saved.termlyTarget}/term.`
      );
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save exercise target.');
    } finally {
      setSavingExerciseTarget(false);
    }
  };

  const handleSaveTargets = async () => {
    const passPct = Number.parseInt(passTargetInput, 10);
    const attPct = Number.parseInt(attTargetInput, 10);
    const exPct = Number.parseInt(exTargetInput, 10);
    if (
      !Number.isFinite(passPct) ||
      passPct < 1 ||
      passPct > 100 ||
      !Number.isFinite(attPct) ||
      attPct < 1 ||
      attPct > 100 ||
      !Number.isFinite(exPct) ||
      exPct < 1 ||
      exPct > 100
    ) {
      setActionError('Targets must be percentages between 1 and 100.');
      return;
    }
    setSavingTargets(true);
    setActionError(null);
    try {
      const saved = await headApi.upsertSchoolTarget({
        classId: targetClassId,
        passRateTargetPct: passPct,
        attendanceTargetPct: attPct,
        exerciseTargetPct: exPct,
      });
      setNotice(
        `Saved targets for ${saved.className}: Pass ${saved.passRateTargetPct}% · Attendance ${saved.attendanceTargetPct}% · Exercises ${saved.exerciseTargetPct}%.`
      );
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save targets.');
    } finally {
      setSavingTargets(false);
    }
  };

  const handleFollowUpLateMark = async (item: LateMarksFollowUpItem) => {
    if (!item.teacherUserId) {
      setActionError(`No teacher assigned for ${item.className} · ${item.subjectName}.`);
      return;
    }
    setActionError(null);
    try {
      await headApi.sendStaffReminder(item.teacherUserId, {
        category: 'LATE_MARKS',
        subject: `Late Marks Follow-up: ${item.className} ${item.subjectName}`,
        message: `Dear ${item.teacherName}, please complete and submit "${item.title}" (${item.enteredCount}/${item.expectedCount} entered) for ${item.className}.`,
      });
      setNotice(`Follow-up reminder sent to ${item.teacherName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send follow-up reminder.');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <View>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Manage School</Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            Terms, classes, departments, timetables, targets &amp; late marks
          </Text>
        </View>

        {/* Horizontal Section Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sectionPills}
        >
          {SECTIONS.map((s) => {
            const active = section === s.key;
            const badgeCount =
              s.key === 'LATE_MARKS' ? (data?.lateMarks.length ?? 0) : 0;
            return (
              <Pressable
                key={s.key}
                onPress={() => {
                  setSection(s.key);
                  setActionError(null);
                }}
                style={[
                  styles.sectionPill,
                  {
                    backgroundColor: active ? colors.primaryButtonBg : colors.card,
                    borderColor: active ? colors.primaryButtonBg : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={s.icon}
                  size={15}
                  color={active ? colors.primaryButtonText : colors.textPrimary}
                />
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    {
                      color: active ? colors.primaryButtonText : colors.textPrimary,
                      fontWeight: active ? '700' : '600',
                    },
                  ]}
                >
                  {s.label}
                  {badgeCount > 0 ? ` (${badgeCount})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {actionError ? (
          <View style={[styles.notice, { backgroundColor: colors.errorBg, borderColor: colors.error }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{actionError}</Text>
          </View>
        ) : null}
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
          <View style={styles.stack}>
            <SkeletonCard height={110} />
            <SkeletonCard height={110} />
          </View>
        ) : data ? (
          <>
            {/* 1. TERMS */}
            {section === 'TERMS' ? (
              <View style={styles.stack}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Academic Terms
                  </Text>
                  <Pressable
                    onPress={() => setTermModalOpen(true)}
                    style={[styles.primarySmallBtn, { backgroundColor: colors.primaryButtonBg }]}
                  >
                    <Ionicons name="add" size={16} color={colors.primaryButtonText} />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      New Term
                    </Text>
                  </Pressable>
                </View>

                {data.terms.length === 0 ? (
                  <EmptyState
                    icon="calendar-outline"
                    title="No terms configured"
                    description="Create Term 1, Term 2, or Term 3 with start and end dates."
                  />
                ) : (
                  data.terms.map((t) => (
                    <View
                      key={t.id}
                      style={[
                        styles.card,
                        {
                          backgroundColor: colors.card,
                          borderColor: t.current ? colors.primaryColor : colors.border,
                        },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={styles.flex}>
                          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                            {t.name} · {t.academicYearName}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            {t.startDate} → {t.endDate}
                          </Text>
                        </View>
                        {t.current ? (
                          <View style={[styles.badge, { backgroundColor: '#DCFCE7' }]}>
                            <Text style={[styles.badgeText, { color: '#16A34A' }]}>ACTIVE</Text>
                          </View>
                        ) : null}
                        {t.locked ? (
                          <View style={[styles.badge, { backgroundColor: '#FEE2E2' }]}>
                            <Text style={[styles.badgeText, { color: '#DC2626' }]}>LOCKED</Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.rowGap}>
                        {!t.current ? (
                          <Pressable
                            onPress={() => void handleActivateTerm(t)}
                            style={[styles.outlineSmallBtn, { borderColor: colors.primaryColor }]}
                          >
                            <Text
                              style={[
                                TYPOGRAPHY.caption,
                                { color: colors.primaryColor, fontWeight: '700' },
                              ]}
                            >
                              Mark Active
                            </Text>
                          </Pressable>
                        ) : null}
                        {actorIsHead ? (
                          <Pressable
                            onPress={() => void handleToggleTermLock(t)}
                            style={[styles.outlineSmallBtn, { borderColor: colors.border }]}
                          >
                            <Ionicons
                              name={t.locked ? 'lock-open-outline' : 'lock-closed-outline'}
                              size={13}
                              color={colors.textPrimary}
                            />
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                              {t.locked ? 'Unlock Term' : 'Lock & Close Term'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {/* 2. CLASSES */}
            {section === 'CLASSES' ? (
              <View style={styles.stack}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Active Classes ({data.classes.length})
                  </Text>
                  <Pressable
                    onPress={() => setClassModalOpen(true)}
                    style={[styles.primarySmallBtn, { backgroundColor: colors.primaryButtonBg }]}
                  >
                    <Ionicons name="add" size={16} color={colors.primaryButtonText} />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      Add Class
                    </Text>
                  </Pressable>
                </View>

                {data.classes.length === 0 ? (
                  <EmptyState
                    icon="grid-outline"
                    title="No classes created yet"
                    description="Create classes such as 1A, 1 Sciences, or 1 Red for student admissions."
                  />
                ) : (
                  data.classes.map((cls) => (
                    <View
                      key={cls.id}
                      style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={styles.flex}>
                          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                            {cls.displayName}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            Form/Grade {cls.formLevel} · Stream: {cls.streamName} · Capacity:{' '}
                            {cls.capacity}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            Class Teacher: {cls.classTeacherName ?? 'Unassigned'} ·{' '}
                            {cls.subjectTeachers.length} subject(s)
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {/* 3. DEPARTMENTS */}
            {section === 'DEPARTMENTS' ? (
              <View style={styles.stack}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Departments &amp; HODs
                  </Text>
                  <Pressable
                    onPress={() => setDeptModalOpen(true)}
                    style={[styles.primarySmallBtn, { backgroundColor: colors.primaryButtonBg }]}
                  >
                    <Ionicons name="add" size={16} color={colors.primaryButtonText} />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      Add Department
                    </Text>
                  </Pressable>
                </View>

                {data.departments.map((dept) => (
                  <View
                    key={dept.id}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                          {dept.name}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          Code: {dept.code} · HOD: {dept.hodName ?? 'Not assigned'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setAssignHodDept(dept)}
                        style={[styles.outlineSmallBtn, { borderColor: colors.primaryColor }]}
                      >
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryColor, fontWeight: '700' },
                          ]}
                        >
                          Assign HOD
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* 4. ASSIGN CLASSES & TIMETABLES */}
            {section === 'TIMETABLES' ? (
              <View style={styles.stack}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                    Assign Classes &amp; Weekly Timetable
                  </Text>
                  <Pressable
                    disabled={uploadingTimetablePdf}
                    onPress={() => void handleUploadTimetablePdf()}
                    style={[
                      styles.primarySmallBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: uploadingTimetablePdf ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name="document-attach-outline"
                      size={15}
                      color={colors.primaryButtonText}
                    />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {uploadingTimetablePdf ? 'Reading PDF...' : 'Upload Timetable PDF'}
                    </Text>
                  </Pressable>
                </View>

                {/* Class Selector */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.rowGap}
                >
                  {data.classes.map((cls) => {
                    const active = cls.id === activeClassId;
                    return (
                      <Pressable
                        key={cls.id}
                        onPress={() => setSelectedClassId(cls.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primaryButtonBg : colors.card,
                            borderColor: active ? colors.primaryButtonBg : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: active ? colors.primaryButtonText : colors.textPrimary },
                          ]}
                        >
                          {cls.displayName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                    ASSIGN TEACHER / SUBJECT / TIMETABLE SLOT
                  </Text>

                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
                    <Pressable
                      onPress={() => setSubjectModalOpen(true)}
                      style={[styles.outlineSmallBtn, { borderColor: colors.primaryColor }]}
                    >
                      <Ionicons name="add" size={14} color={colors.primaryColor} />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryColor, fontWeight: '700' },
                        ]}
                      >
                        Add Subject
                      </Text>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    {data.subjects.map((sub) => {
                      const active = sub.id === activeSubjectId;
                      return (
                        <Pressable
                          key={sub.id}
                          onPress={() => setAssignSubjectId(sub.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primaryButtonBg : colors.background,
                              borderColor: active ? colors.primaryButtonBg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {sub.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Teacher</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    {data.teachers.map((t) => {
                      const active = t.userId === activeTeacherId;
                      return (
                        <Pressable
                          key={t.userId}
                          onPress={() => setAssignTeacherId(t.userId)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primaryButtonBg : colors.background,
                              borderColor: active ? colors.primaryButtonBg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {t.fullName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.rowGap}>
                    <Pressable
                      disabled={savingTimetable}
                      onPress={() => void handleAssignSubjectTeacher()}
                      style={[
                        styles.outlineSmallBtn,
                        { borderColor: colors.primaryColor, paddingVertical: 8 },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryColor, fontWeight: '700' },
                        ]}
                      >
                        Assign Subject Teacher
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                    Timetable Day &amp; Period
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    {DAYS.map((d) => {
                      const active = slotDay === d;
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
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {d.slice(0, 3)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.rowGap}>
                    <TextInput
                      value={slotPeriod}
                      onChangeText={setSlotPeriod}
                      placeholder="Period (1-9)"
                      placeholderTextColor={colors.textSecondary}
                      keyboardType="number-pad"
                      style={[
                        styles.input,
                        {
                          width: 110,
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                    <TextInput
                      value={slotRoom}
                      onChangeText={setSlotRoom}
                      placeholder="Room (optional)"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.input,
                        styles.flex,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <Pressable
                    disabled={savingTimetable}
                    onPress={() => void handleAddTimetableSlot()}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: savingTimetable ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {savingTimetable ? 'Saving...' : 'Save Timetable Slot'}
                    </Text>
                  </Pressable>
                </View>

                {selectedManagedClass && selectedManagedClass.subjectTeachers.length > 0 ? (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                      {selectedManagedClass.displayName.toUpperCase()} SUBJECT TEACHERS
                    </Text>
                    {selectedManagedClass.subjectTeachers.map((st) => (
                      <View key={st.allocationId} style={styles.rowBetween}>
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                          {st.subjectName} — {st.teacherName}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {classTimetable.length > 0 ? (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                      WEEKLY TIMETABLE SLOTS ({classTimetable.length})
                    </Text>
                    {classTimetable.slice(0, 20).map((slot) => (
                      <View key={slot.id} style={styles.rowBetween}>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                          {slot.dayOfWeek.slice(0, 3)} P{slot.periodNumber} · {slot.subjectName}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          {slot.teacherName}
                          {slot.room ? ` (${slot.room})` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* 5. TARGETS (Exercise Marks Weekly/Monthly/Termly + School Thresholds) */}
            {section === 'TARGETS' ? (
              <View style={styles.stack}>
                <View>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Exercise Marks Targets (Weekly / Monthly / Termly)
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Used to measure teacher exercise logging and student performance metrics.
                  </Text>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Class</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    {data.classes.map((cls) => {
                      const active = cls.id === activeExClassId;
                      return (
                        <Pressable
                          key={cls.id}
                          onPress={() => {
                            setExTargetClassId(cls.id);
                            setEditingExTargetId(null);
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primaryButtonBg : colors.background,
                              borderColor: active ? colors.primaryButtonBg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {cls.displayName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
                    <Pressable
                      onPress={() => setSubjectModalOpen(true)}
                      style={[styles.outlineSmallBtn, { borderColor: colors.primaryColor }]}
                    >
                      <Ionicons name="add" size={14} color={colors.primaryColor} />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryColor, fontWeight: '700' },
                        ]}
                      >
                        Add Subject
                      </Text>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    {data.subjects.map((sub) => {
                      const active = sub.id === activeExSubjectId;
                      return (
                        <Pressable
                          key={sub.id}
                          onPress={() => {
                            setExTargetSubjectId(sub.id);
                            setEditingExTargetId(null);
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primaryButtonBg : colors.background,
                              borderColor: active ? colors.primaryButtonBg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {sub.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.rowGap}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Weekly
                      </Text>
                      <TextInput
                        value={weeklyTargetInput}
                        onChangeText={(text) => {
                          setWeeklyTargetInput(text);
                          const num = Number.parseInt(text, 10);
                          if (Number.isFinite(num) && num > 0) {
                            setMonthlyTargetInput(String(num * 4));
                            setTermlyTargetInput(String(num * 12));
                          }
                        }}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Monthly
                      </Text>
                      <TextInput
                        value={monthlyTargetInput}
                        onChangeText={setMonthlyTargetInput}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Termly
                      </Text>
                      <TextInput
                        value={termlyTargetInput}
                        onChangeText={setTermlyTargetInput}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <Pressable
                    disabled={savingExerciseTarget}
                    onPress={() => void handleSaveExerciseTarget()}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: savingExerciseTarget ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {savingExerciseTarget
                        ? 'Saving...'
                        : editingExTargetId
                          ? 'Update Exercise Target'
                          : 'Save Exercise Target'}
                    </Text>
                  </Pressable>
                </View>

                {/* Configured Exercise Targets List */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                    CONFIGURED EXERCISE TARGETS ({data.exerciseTargets.length})
                  </Text>
                  {data.exerciseTargets.length === 0 ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      No class/subject exercise targets set yet. Add one above to track performance.
                    </Text>
                  ) : (
                    data.exerciseTargets.map((et) => (
                      <Pressable
                        key={et.id}
                        onPress={() => {
                          setEditingExTargetId(et.id);
                          setExTargetClassId(et.classId);
                          setExTargetSubjectId(et.subjectId);
                          setWeeklyTargetInput(String(et.weeklyTarget));
                          setMonthlyTargetInput(String(et.monthlyTarget));
                          setTermlyTargetInput(String(et.termlyTarget));
                        }}
                        style={[
                          styles.rowBetween,
                          {
                            paddingVertical: 6,
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: colors.border,
                          },
                        ]}
                      >
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, flex: 1 }]}>
                          {et.className} · {et.subjectName}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                          {et.weeklyTarget}/wk · {et.monthlyTarget}/mo · {et.termlyTarget}/term
                        </Text>
                      </Pressable>
                    ))
                  )}
                </View>

                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, marginTop: 4 }]}>
                  School &amp; Class Percentage Thresholds
                </Text>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Scope (School Default or Specific Class)
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.rowGap}
                  >
                    <Pressable
                      onPress={() => {
                        setTargetClassId(null);
                        setPassTargetInput(String(data.targets.schoolDefault.passRateTargetPct));
                        setAttTargetInput(String(data.targets.schoolDefault.attendanceTargetPct));
                        setExTargetInput(String(data.targets.schoolDefault.exerciseTargetPct));
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor:
                            targetClassId === null ? colors.primaryButtonBg : colors.background,
                          borderColor:
                            targetClassId === null ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          {
                            color:
                              targetClassId === null
                                ? colors.primaryButtonText
                                : colors.textPrimary,
                          },
                        ]}
                      >
                        School Default
                      </Text>
                    </Pressable>
                    {data.classes.map((cls) => {
                      const active = targetClassId === cls.id;
                      const existing = data.targets.classTargets.find(
                        (t) => t.classId === cls.id
                      );
                      return (
                        <Pressable
                          key={cls.id}
                          onPress={() => {
                            setTargetClassId(cls.id);
                            if (existing) {
                              setPassTargetInput(String(existing.passRateTargetPct));
                              setAttTargetInput(String(existing.attendanceTargetPct));
                              setExTargetInput(String(existing.exerciseTargetPct));
                            }
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primaryButtonBg : colors.background,
                              borderColor: active ? colors.primaryButtonBg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              { color: active ? colors.primaryButtonText : colors.textPrimary },
                            ]}
                          >
                            {cls.displayName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.rowGap}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Pass Rate %
                      </Text>
                      <TextInput
                        value={passTargetInput}
                        onChangeText={setPassTargetInput}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Attendance %
                      </Text>
                      <TextInput
                        value={attTargetInput}
                        onChangeText={setAttTargetInput}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Exercises %
                      </Text>
                      <TextInput
                        value={exTargetInput}
                        onChangeText={setExTargetInput}
                        keyboardType="number-pad"
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <Pressable
                    disabled={savingTargets}
                    onPress={() => void handleSaveTargets()}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: savingTargets ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {savingTargets ? 'Saving...' : 'Save Targets'}
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                    ACTIVE TARGETS
                  </Text>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                    School Default: Pass {data.targets.schoolDefault.passRateTargetPct}% ·
                    Attendance {data.targets.schoolDefault.attendanceTargetPct}% · Exercises{' '}
                    {data.targets.schoolDefault.exerciseTargetPct}%
                  </Text>
                  {data.targets.classTargets.map((ct) => (
                    <Text key={ct.classId} style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {ct.className}: Pass {ct.passRateTargetPct}% · Attendance{' '}
                      {ct.attendanceTargetPct}% · Exercises {ct.exerciseTargetPct}%
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}

            {/* 6. LATE MARKS FOLLOW-UP */}
            {section === 'LATE_MARKS' ? (
              <View style={styles.stack}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Late Marks Follow-up ({data.lateMarks.length})
                </Text>

                {data.lateMarks.length === 0 ? (
                  <EmptyState
                    icon="checkmark-circle-outline"
                    title="All mark sheets submitted"
                    description="No overdue or draft mark submissions found for the active term."
                  />
                ) : (
                  data.lateMarks.map((item) => (
                    <View
                      key={item.id}
                      style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: '#DC2626' },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={styles.flex}>
                          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                            {item.className} · {item.subjectName}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            Teacher: {item.teacherName}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: '#DC2626', fontWeight: '600' }]}>
                            {item.detail}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => void handleFollowUpLateMark(item)}
                          style={[
                            styles.primarySmallBtn,
                            { backgroundColor: colors.primaryButtonBg },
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
                            Remind
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {/* New Term Modal */}
      <Modal
        visible={termModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTermModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTermModalOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Create Academic Term
            </Text>
            <View style={styles.rowGap}>
              {(['Term 1', 'Term 2', 'Term 3'] as const).map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => setTermName(preset)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        termName === preset ? colors.primaryButtonBg : colors.background,
                      borderColor: termName === preset ? colors.primaryButtonBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color:
                          termName === preset ? colors.primaryButtonText : colors.textPrimary,
                      },
                    ]}
                  >
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={termName}
              onChangeText={setTermName}
              placeholder="Term Name (e.g. Term 1)"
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
              value={termStart}
              onChangeText={setTermStart}
              placeholder="Start Date (YYYY-MM-DD)"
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
              value={termEnd}
              onChangeText={setTermEnd}
              placeholder="End Date (YYYY-MM-DD)"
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
            <Pressable
              onPress={() => setTermCurrent((p) => !p)}
              style={styles.rowGap}
            >
              <Ionicons
                name={termCurrent ? 'checkbox' : 'square-outline'}
                size={18}
                color={colors.primaryColor}
              />
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                Set as Active Term
              </Text>
            </Pressable>
            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setTermModalOpen(false)}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingTerm}
                onPress={() => void handleCreateTerm()}
                style={[styles.primaryBtn, styles.flex, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingTerm ? 'Saving...' : 'Create Term'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* New Class Modal */}
      <Modal
        visible={classModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setClassModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setClassModalOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Create Class
            </Text>
            <TextInput
              value={formLevel}
              onChangeText={setFormLevel}
              placeholder="Form / Grade Level (1 - 6)"
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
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
              value={streamName}
              onChangeText={setStreamName}
              placeholder="Stream / Initial (e.g. A, Sciences, Red)"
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
              value={classDisplayName}
              onChangeText={setClassDisplayName}
              placeholder="Display Name (e.g. 1A, 1 Sciences, Form 1 Red)"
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
            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setClassModalOpen(false)}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingClass}
                onPress={() => void handleCreateClass()}
                style={[styles.primaryBtn, styles.flex, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingClass ? 'Saving...' : 'Create Class'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* New Department Modal */}
      <Modal
        visible={deptModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDeptModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDeptModalOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Create Department
            </Text>
            <TextInput
              value={deptName}
              onChangeText={setDeptName}
              placeholder="Department Name (e.g. Mathematics, Sciences)"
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
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Optional: Assign HOD now
            </Text>
            <ScrollView style={{ maxHeight: 150 }} contentContainerStyle={{ gap: 6 }}>
              {(data?.staff ?? []).map((st) => {
                const active = deptHodId === st.id;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => setDeptHodId(active ? null : st.id)}
                    style={[
                      styles.rowBetween,
                      {
                        padding: 8,
                        borderRadius: RADII.sm,
                        borderWidth: 1,
                        borderColor: active ? colors.primaryColor : colors.border,
                      },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                      {st.fullName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setDeptModalOpen(false)}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingDept}
                onPress={() => void handleCreateDepartment()}
                style={[styles.primaryBtn, styles.flex, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingDept ? 'Saving...' : 'Create'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Assign HOD Modal */}
      <Modal
        visible={assignHodDept !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAssignHodDept(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAssignHodDept(null)} />
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Assign HOD · {assignHodDept?.name}
            </Text>
            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 6 }}>
              {(data?.staff ?? []).map((st) => (
                <Pressable
                  key={st.id}
                  onPress={() => assignHodDept && void handleAssignHod(assignHodDept, st.id)}
                  style={[
                    styles.rowBetween,
                    {
                      padding: 10,
                      borderRadius: RADII.sm,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                    {st.fullName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                    Select
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Subject Modal */}
      <Modal
        visible={subjectModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubjectModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubjectModalOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Add New Subject
            </Text>
            <TextInput
              value={newSubjectName}
              onChangeText={(text) => {
                setNewSubjectName(text);
                if (!newSubjectCode.trim()) {
                  setNewSubjectCode(
                    text
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 6)
                  );
                }
              }}
              placeholder="Subject Name (e.g. Mathematics)"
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
              value={newSubjectCode}
              onChangeText={(text) =>
                setNewSubjectCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))
              }
              placeholder="Subject Code (e.g. MATH)"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="characters"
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
              value={newSubjectDept}
              onChangeText={setNewSubjectDept}
              placeholder="Department (optional, e.g. Sciences)"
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
            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setSubjectModalOpen(false)}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingSubject}
                onPress={() => void handleCreateSubject()}
                style={[styles.primaryBtn, styles.flex, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingSubject ? 'Saving...' : 'Add Subject'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Timetable PDF Upload Preview & Implement Modal */}
      <Modal
        visible={timetablePreview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setTimetablePreview(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTimetablePreview(null)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border, maxHeight: '82%' },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Timetable PDF Preview
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {timetablePreview?.fileName} · {timetablePreview?.matchedCount ?? 0} of{' '}
                  {timetablePreview?.parsedCount ?? 0} slots matched
                </Text>
              </View>
              <Pressable onPress={() => setTimetablePreview(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {timetablePreview && timetablePreview.warnings.length > 0 ? (
              <View
                style={[
                  styles.notice,
                  { backgroundColor: colors.errorBg, borderColor: colors.error },
                ]}
              >
                {timetablePreview.warnings.slice(0, 3).map((w, idx) => (
                  <Text key={idx} style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                    • {w}
                  </Text>
                ))}
              </View>
            ) : null}

            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
              {(timetablePreview?.entries ?? []).slice(0, 40).map((entry, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.rowBetween,
                    {
                      padding: 8,
                      borderRadius: RADII.sm,
                      borderWidth: 1,
                      borderColor: entry.matched ? colors.border : colors.error,
                    },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {entry.className} · {entry.dayOfWeek.slice(0, 3)} P{entry.periodNumber} ·{' '}
                      {entry.subjectName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {entry.teacherName || 'Unassigned'}
                      {entry.warning ? ` · ${entry.warning}` : ''}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setTimetablePreview(null)}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={publishingTimetable}
                onPress={() => void handlePublishTimetablePdf()}
                style={[
                  styles.primaryBtn,
                  styles.flex,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: publishingTimetable ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {publishingTimetable ? 'Implementing...' : 'Implement Timetable'}
                </Text>
              </Pressable>
            </View>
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
  sectionPills: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  sectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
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
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  flex: { flex: 1, gap: 2 },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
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
  primarySmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
  },
  outlineSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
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
});
