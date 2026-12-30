import React, { useEffect, useMemo, useState } from 'react';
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
import { academicsApi, schoolPeriodsApi, seniorMasterApi } from '../../api/endpoints';
import {
  ExerciseTargetResponse,
  ManagedClassItem,
  SchoolPeriodItem,
  SubjectResponse,
  TeacherOptionItem,
} from '../../api/types';
import { BellScheduleSection } from '../../components/BellScheduleSection';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { TimetableUploadPreviewModal } from '../../components/TimetableUploadPreviewModal';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { ProgressScreen } from './ProgressScreen';

interface ManageClassesScreenProps {
  initialSection?: 'CLASSES' | 'BELL_SCHEDULE' | 'PROGRESS';
}

const FORM_LEVELS = [1, 2, 3, 4, 5, 6] as const;
const STREAM_PRESETS = ['Science', 'Humanities', 'Commercials', 'Arts', 'A', 'B'] as const;

function formLabel(level: number): string {
  if (level === 5) return 'Lower 6';
  if (level === 6) return 'Upper 6';
  return `Form ${level}`;
}

export function ManageClassesScreen({ initialSection = 'CLASSES' }: ManageClassesScreenProps) {
  const { colors } = useTheme();
  const [topSection, setTopSection] = useState<'CLASSES' | 'BELL_SCHEDULE' | 'PROGRESS'>(initialSection);
  const [selectedFormFilter, setSelectedFormFilter] = useState<number | 'ALL'>('ALL');
  const [schoolPeriods, setSchoolPeriods] = useState<SchoolPeriodItem[]>([]);
  const [uploadModalVisible, setUploadModalVisible] = useState(false);

  useEffect(() => {
    setTopSection(initialSection);
  }, [initialSection]);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Create / Edit Class modal state
  const [classModalVisible, setClassModalVisible] = useState(false);
  const [editingClass, setEditingClass] = useState<ManagedClassItem | null>(null);
  const [formLevel, setFormLevel] = useState<number>(1);
  const [streamName, setStreamName] = useState('Science');
  const [displayName, setDisplayName] = useState('');
  const [capacityInput, setCapacityInput] = useState('40');
  const [classTeacherId, setClassTeacherId] = useState<number | null>(null);
  const [savingClass, setSavingClass] = useState(false);

  // Assign / Swap Subject Teacher modal state
  const [subjectModalClass, setSubjectModalClass] = useState<ManagedClassItem | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<number | null>(null);
  const [savingSubjectTeacher, setSavingSubjectTeacher] = useState(false);

  // Exercise Target modal state
  const [targetModalClass, setTargetModalClass] = useState<ManagedClassItem | null>(null);
  const [targetSubjectId, setTargetSubjectId] = useState<number | null>(null);
  const [weeklyInput, setWeeklyInput] = useState('3');
  const [monthlyInput, setMonthlyInput] = useState('12');
  const [termlyInput, setTermlyInput] = useState('36');
  const [savingTarget, setSavingTarget] = useState(false);

  const { data, loading, refreshing, error, refresh } = useApi<{
    classes: ManagedClassItem[];
    subjects: SubjectResponse[];
    teachers: TeacherOptionItem[];
    targets: ExerciseTargetResponse[];
  }>(
    async () => {
      const [classes, subjects, teachers, targets, periods] = await Promise.all([
        seniorMasterApi.listManagedClasses(),
        academicsApi.getSubjects(true),
        seniorMasterApi.listTeachers(),
        seniorMasterApi.listTargets(),
        schoolPeriodsApi.list().catch(() => [] as SchoolPeriodItem[]),
      ]);
      setSchoolPeriods(periods);
      return { classes, subjects, teachers, targets };
    },
    [],
    'senior-master-manage-classes'
  );

  const filteredClasses = useMemo(() => {
    const list = data?.classes ?? [];
    if (selectedFormFilter === 'ALL') return list;
    return list.filter((c) => c.formLevel === selectedFormFilter);
  }, [data, selectedFormFilter]);

  const targetsByClassId = useMemo(() => {
    const map = new Map<number, ExerciseTargetResponse[]>();
    for (const t of data?.targets ?? []) {
      const existing = map.get(t.classId) ?? [];
      existing.push(t);
      map.set(t.classId, existing);
    }
    return map;
  }, [data]);

  const openCreateClass = () => {
    setEditingClass(null);
    setFormLevel(selectedFormFilter === 'ALL' ? 1 : selectedFormFilter);
    setStreamName('Science');
    setDisplayName('');
    setCapacityInput('40');
    setClassTeacherId(null);
    setFormError(null);
    setClassModalVisible(true);
  };

  const openEditClass = (cls: ManagedClassItem) => {
    setEditingClass(cls);
    setFormLevel(cls.formLevel);
    setStreamName(cls.streamName);
    setDisplayName(cls.displayName);
    setCapacityInput(String(cls.capacity));
    setClassTeacherId(cls.classTeacherId);
    setFormError(null);
    setClassModalVisible(true);
  };

  const handleSaveClass = async () => {
    if (!streamName.trim()) {
      setFormError('Enter a stream name (e.g. Science, Humanities, Commercials).');
      return;
    }
    setSavingClass(true);
    setFormError(null);
    try {
      const payload = {
        formLevel,
        streamName: streamName.trim(),
        displayName: displayName.trim() || undefined,
        capacity: Math.max(1, Number(capacityInput) || 40),
        classTeacherId,
        active: true,
      };
      const saved = editingClass
        ? await seniorMasterApi.updateClass(editingClass.id, payload)
        : await seniorMasterApi.createClass(payload);
      setNotice(
        editingClass
          ? `Updated ${saved.displayName}${saved.classTeacherName ? ` · Class Teacher: ${saved.classTeacherName}` : ''}.`
          : `Created ${saved.displayName} (synced with Head & student admissions).`
      );
      setClassModalVisible(false);
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save class.');
    } finally {
      setSavingClass(false);
    }
  };

  const openAssignSubjectTeacher = (cls: ManagedClassItem, presetSubjectId?: number) => {
    setSubjectModalClass(cls);
    setSelectedSubjectId(presetSubjectId ?? data?.subjects[0]?.id ?? null);
    const existing = presetSubjectId
      ? cls.subjectTeachers.find((s) => s.subjectId === presetSubjectId)
      : undefined;
    setSelectedTeacherId(existing?.teacherUserId ?? data?.teachers[0]?.userId ?? null);
    setFormError(null);
  };

  const handleAssignSubjectTeacher = async () => {
    if (!subjectModalClass || !selectedSubjectId || !selectedTeacherId) {
      setFormError('Select both a subject and a teacher.');
      return;
    }
    setSavingSubjectTeacher(true);
    setFormError(null);
    try {
      const assigned = await seniorMasterApi.assignSubjectTeacher(subjectModalClass.id, {
        subjectId: selectedSubjectId,
        teacherUserId: selectedTeacherId,
      });
      setNotice(
        `Assigned ${assigned.teacherName} to ${subjectModalClass.displayName} · ${assigned.subjectName}.`
      );
      setSubjectModalClass(null);
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to assign subject teacher.');
    } finally {
      setSavingSubjectTeacher(false);
    }
  };

  const handleRemoveSubjectTeacher = async (cls: ManagedClassItem, allocationId: number) => {
    try {
      await seniorMasterApi.removeSubjectTeacher(cls.id, allocationId);
      setNotice(`Removed subject teacher from ${cls.displayName}.`);
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to remove assignment.');
    }
  };

  const openTargetModal = (cls: ManagedClassItem) => {
    setTargetModalClass(cls);
    setTargetSubjectId(data?.subjects[0]?.id ?? null);
    setWeeklyInput('3');
    setMonthlyInput('12');
    setTermlyInput('36');
    setFormError(null);
  };

  const handleSaveTarget = async () => {
    if (!targetModalClass || !targetSubjectId) {
      setFormError('Select a subject for the exercise target.');
      return;
    }
    const weekly = Math.max(1, Number(weeklyInput) || 1);
    const monthly = Math.max(weekly, Number(monthlyInput) || weekly * 4);
    const termly = Math.max(monthly, Number(termlyInput) || weekly * 12);

    setSavingTarget(true);
    setFormError(null);
    try {
      const saved = await seniorMasterApi.createTarget({
        classId: targetModalClass.id,
        subjectId: targetSubjectId,
        weeklyTarget: weekly,
        monthlyTarget: monthly,
        termlyTarget: termly,
      });
      setNotice(
        `Saved target for ${saved.className} · ${saved.subjectName} (${saved.weeklyTarget}/wk · ${saved.monthlyTarget}/mo · ${saved.termlyTarget}/term).`
      );
      setTargetModalClass(null);
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save exercise target.');
    } finally {
      setSavingTarget(false);
    }
  };

  if (topSection === 'PROGRESS') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.segmentTopWrapper}>
          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {(['CLASSES', 'BELL_SCHEDULE', 'PROGRESS'] as const).map((tab) => {
              const active = topSection === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setTopSection(tab)}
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
                    {tab === 'CLASSES' ? 'Classes' : tab === 'BELL_SCHEDULE' ? 'Bell Schedule' : 'Progress'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <ProgressScreen />
      </View>
    );
  }

  if (topSection === 'BELL_SCHEDULE') {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.inner}>
          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {(['CLASSES', 'BELL_SCHEDULE', 'PROGRESS'] as const).map((tab) => {
              const active = topSection === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setTopSection(tab)}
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
                    {tab === 'CLASSES' ? 'Classes' : tab === 'BELL_SCHEDULE' ? 'Bell Schedule' : 'Progress'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.rowBetween}>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary, flex: 1 }]}>
              Bell Schedule &amp; Timetable Upload
            </Text>
            <Pressable
              onPress={() => setUploadModalVisible(true)}
              style={[styles.addBtn, { backgroundColor: colors.primaryButtonBg }]}
            >
              <Ionicons name="cloud-upload-outline" size={16} color={colors.primaryButtonText} />
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                Upload Timetable
              </Text>
            </Pressable>
          </View>

          {notice ? (
            <View style={{ backgroundColor: colors.successBg, borderColor: colors.successText, borderWidth: 1, borderRadius: RADII.md, padding: SPACING.sm }}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText, fontWeight: '600' }]}>{notice}</Text>
            </View>
          ) : null}

          <BellScheduleSection onScheduleUpdated={setSchoolPeriods} />

          <TimetableUploadPreviewModal
            visible={uploadModalVisible}
            onClose={() => setUploadModalVisible(false)}
            onSaved={(msg) => {
              setNotice(msg);
              void refresh();
            }}
            periods={schoolPeriods}
            classes={data?.classes ?? []}
            subjects={data?.subjects ?? []}
            teachers={data?.teachers ?? []}
          />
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
        {/* Subtle Top Segmented Toggle: Classes | Bell Schedule | Progress */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {(['CLASSES', 'BELL_SCHEDULE', 'PROGRESS'] as const).map((tab) => {
            const active = topSection === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setTopSection(tab)}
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
                  {tab === 'CLASSES' ? 'Classes' : tab === 'BELL_SCHEDULE' ? 'Bell Schedule' : 'Progress'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Header */}
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              SCHOOL STRUCTURE &amp; ALLOCATIONS
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              Manage Classes
            </Text>
          </View>
          <Pressable
            onPress={openCreateClass}
            style={({ pressed }) => [
              styles.addBtn,
              { backgroundColor: colors.primaryButtonBg, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="add" size={18} color={colors.primaryButtonText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
              New Class
            </Text>
          </Pressable>
        </View>

        {/* Form Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            onPress={() => setSelectedFormFilter('ALL')}
            style={[
              styles.chip,
              {
                backgroundColor: selectedFormFilter === 'ALL' ? colors.primaryButtonBg : colors.card,
                borderColor: selectedFormFilter === 'ALL' ? colors.primaryButtonBg : colors.border,
              },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: selectedFormFilter === 'ALL' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '600',
                },
              ]}
            >
              All Forms
            </Text>
          </Pressable>
          {FORM_LEVELS.map((lvl) => {
            const active = selectedFormFilter === lvl;
            return (
              <Pressable
                key={lvl}
                onPress={() => setSelectedFormFilter(lvl)}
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
                    { color: active ? colors.primaryButtonText : colors.textPrimary, fontWeight: '600' },
                  ]}
                >
                  {formLabel(lvl)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {notice ? (
          <View style={[styles.notice, { backgroundColor: colors.successBg, borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {loading && !data ? (
          <View style={styles.stack}>
            <SkeletonCard height={120} />
            <SkeletonCard height={120} />
          </View>
        ) : filteredClasses.length === 0 ? (
          <EmptyState
            icon="school-outline"
            title="No classes yet"
            description="Tap New Class to create Form 1–6 Science, Commercials, Humanities, or Arts classes."
            actionLabel="Create Class"
            onAction={openCreateClass}
          />
        ) : (
          <View style={styles.stack}>
            {filteredClasses.map((cls) => {
              const classTargets = targetsByClassId.get(cls.id) ?? [];
              return (
                <View
                  key={cls.id}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                        {cls.displayName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Class Teacher: {cls.classTeacherName || 'Not assigned'} · Cap {cls.capacity}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => openEditClass(cls)}
                      style={[styles.outlineBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="create-outline" size={14} color={colors.textPrimary} />
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                        Edit
                      </Text>
                    </Pressable>
                  </View>

                  {/* Subject Teachers */}
                  <View style={[styles.subSection, { borderTopColor: colors.border }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                        SUBJECT TEACHERS ({cls.subjectTeachers.length})
                      </Text>
                      <Pressable onPress={() => openAssignSubjectTeacher(cls)}>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                          + Assign / Swap
                        </Text>
                      </Pressable>
                    </View>

                    {cls.subjectTeachers.length === 0 ? (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        No subject teachers assigned yet.
                      </Text>
                    ) : (
                      cls.subjectTeachers.map((st) => (
                        <View key={st.allocationId} style={styles.assignmentRow}>
                          <Pressable
                            onPress={() => openAssignSubjectTeacher(cls, st.subjectId)}
                            style={styles.flex}
                          >
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                              {st.subjectName}
                            </Text>
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                              {st.teacherName} (tap to swap)
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleRemoveSubjectTeacher(cls, st.allocationId)}
                            hitSlop={8}
                          >
                            <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
                          </Pressable>
                        </View>
                      ))
                    )}
                  </View>

                  {/* Exercise Targets */}
                  <View style={[styles.subSection, { borderTopColor: colors.border }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                        EXERCISE TARGETS ({classTargets.length})
                      </Text>
                      <Pressable onPress={() => openTargetModal(cls)}>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                          + Set Target
                        </Text>
                      </Pressable>
                    </View>
                    {classTargets.length > 0 ? (
                      <View style={styles.chipRowWrap}>
                        {classTargets.map((t) => (
                          <View
                            key={t.id}
                            style={[
                              styles.targetPill,
                              { backgroundColor: colors.background, borderColor: colors.border },
                            ]}
                          >
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                              {t.subjectName}: {t.weeklyTarget}/wk · {t.monthlyTarget}/mo · {t.termlyTarget}/term
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        No weekly/monthly/termly targets set yet.
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* CREATE / EDIT CLASS MODAL */}
      <Modal
        visible={classModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setClassModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setClassModalVisible(false)} />
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {editingClass ? `Edit ${editingClass.displayName}` : 'Create New Class'}
                </Text>
                <Pressable onPress={() => setClassModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text> : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Form Level</Text>
              <View style={styles.chipRowWrap}>
                {FORM_LEVELS.map((lvl) => {
                  const active = formLevel === lvl;
                  return (
                    <Pressable
                      key={lvl}
                      onPress={() => setFormLevel(lvl)}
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
                        {formLabel(lvl)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Stream / Track</Text>
              <View style={styles.chipRowWrap}>
                {STREAM_PRESETS.map((preset) => {
                  const active = streamName.toLowerCase() === preset.toLowerCase();
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setStreamName(preset)}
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
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={streamName}
                onChangeText={setStreamName}
                placeholder="Or type custom stream (e.g. Science 1)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Display Name (optional — auto-formatted if blank)
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder={`e.g. ${formLabel(formLevel)} ${streamName}`}
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Capacity</Text>
              <TextInput
                value={capacityInput}
                onChangeText={setCapacityInput}
                keyboardType="number-pad"
                placeholder="40"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Class Teacher (optional)
              </Text>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                <Pressable
                  onPress={() => setClassTeacherId(null)}
                  style={[
                    styles.pickerRow,
                    {
                      backgroundColor: classTeacherId === null ? colors.pillBg : colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Unassigned</Text>
                </Pressable>
                {(data?.teachers ?? []).map((t) => {
                  const active = classTeacherId === t.userId;
                  return (
                    <Pressable
                      key={t.userId}
                      onPress={() => setClassTeacherId(t.userId)}
                      style={[
                        styles.pickerRow,
                        {
                          backgroundColor: active ? colors.pillBg : colors.background,
                          borderColor: active ? colors.activeTab : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.textPrimary, fontWeight: active ? '700' : '400' },
                        ]}
                      >
                        {t.fullName} · {t.department}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                disabled={savingClass}
                onPress={() => void handleSaveClass()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingClass ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingClass ? 'Saving...' : editingClass ? 'Save Class Changes' : 'Create Class'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ASSIGN / SWAP SUBJECT TEACHER MODAL */}
      <Modal
        visible={subjectModalClass !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSubjectModalClass(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubjectModalClass(null)} />
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                  Subject Teacher · {subjectModalClass?.displayName}
                </Text>
                <Pressable onPress={() => setSubjectModalClass(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text> : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>1. Select Subject</Text>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {(data?.subjects ?? []).map((subj) => {
                  const active = selectedSubjectId === subj.id;
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => setSelectedSubjectId(subj.id)}
                      style={[
                        styles.pickerRow,
                        {
                          backgroundColor: active ? colors.pillBg : colors.background,
                          borderColor: active ? colors.activeTab : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.textPrimary, fontWeight: active ? '700' : '400' },
                        ]}
                      >
                        {subj.name} ({subj.code})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>2. Select Teacher</Text>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {(data?.teachers ?? []).map((t) => {
                  const active = selectedTeacherId === t.userId;
                  return (
                    <Pressable
                      key={t.userId}
                      onPress={() => setSelectedTeacherId(t.userId)}
                      style={[
                        styles.pickerRow,
                        {
                          backgroundColor: active ? colors.pillBg : colors.background,
                          borderColor: active ? colors.activeTab : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.textPrimary, fontWeight: active ? '700' : '400' },
                        ]}
                      >
                        {t.fullName} · {t.department}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                disabled={savingSubjectTeacher}
                onPress={() => void handleAssignSubjectTeacher()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingSubjectTeacher ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingSubjectTeacher ? 'Assigning...' : 'Save Subject Teacher'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* SET EXERCISE TARGET MODAL */}
      <Modal
        visible={targetModalClass !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setTargetModalClass(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTargetModalClass(null)} />
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                  Exercise Target · {targetModalClass?.displayName}
                </Text>
                <Pressable onPress={() => setTargetModalClass(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text> : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {(data?.subjects ?? []).map((subj) => {
                  const active = targetSubjectId === subj.id;
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => setTargetSubjectId(subj.id)}
                      style={[
                        styles.pickerRow,
                        {
                          backgroundColor: active ? colors.pillBg : colors.background,
                          borderColor: active ? colors.activeTab : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.textPrimary, fontWeight: active ? '700' : '400' },
                        ]}
                      >
                        {subj.name} ({subj.code})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.quotaRow}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Weekly</Text>
                  <TextInput
                    value={weeklyInput}
                    onChangeText={(v) => {
                      setWeeklyInput(v);
                      const n = Number(v);
                      if (Number.isFinite(n) && n > 0) {
                        setMonthlyInput(String(n * 4));
                        setTermlyInput(String(n * 12));
                      }
                    }}
                    keyboardType="number-pad"
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Monthly</Text>
                  <TextInput
                    value={monthlyInput}
                    onChangeText={setMonthlyInput}
                    keyboardType="number-pad"
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Termly</Text>
                  <TextInput
                    value={termlyInput}
                    onChangeText={setTermlyInput}
                    keyboardType="number-pad"
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                  />
                </View>
              </View>

              <Pressable
                disabled={savingTarget}
                onPress={() => void handleSaveTarget()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingTarget ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingTarget ? 'Saving...' : 'Save Exercise Target'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  segmentTopWrapper: {
    paddingTop: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
    width: '100%',
    maxWidth: 680,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  scrollContent: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  inner: { width: '100%', maxWidth: 680, gap: SPACING.md },
  flex: { flex: 1, gap: 2 },
  eyebrow: { letterSpacing: 0.8, fontWeight: '600' },
  stack: { gap: SPACING.sm },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
  },
  chipRow: { gap: SPACING.xs, paddingVertical: 2 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  subSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  assignmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    gap: SPACING.sm,
  },
  targetPill: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: SPACING.lg,
  },
  modalCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  pickerScroll: {
    maxHeight: 130,
  },
  pickerRow: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 3,
    marginBottom: 4,
  },
  quotaRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  primaryBtn: {
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: 4,
  },
});
