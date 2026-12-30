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
import { ExerciseTargetResponse, SchoolPeriodItem, TimetableSlotResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface TimetableScreenProps {
  initialTab?: 'CLASSES' | 'TARGETS';
}

const DAYS = [
  { key: 'MONDAY', short: 'MON' },
  { key: 'TUESDAY', short: 'TUE' },
  { key: 'WEDNESDAY', short: 'WED' },
  { key: 'THURSDAY', short: 'THU' },
  { key: 'FRIDAY', short: 'FRI' },
] as const;

const DEFAULT_SCHOOL_PERIODS: SchoolPeriodItem[] = [
  { id: -1, schoolId: 0, label: 'Period 1', startTime: '07:15', endTime: '07:45', periodType: 'LESSON', sortOrder: 1, lessonNumber: 1 },
  { id: -2, schoolId: 0, label: 'Period 2', startTime: '07:45', endTime: '08:20', periodType: 'LESSON', sortOrder: 2, lessonNumber: 2 },
  { id: -3, schoolId: 0, label: 'Period 3', startTime: '08:20', endTime: '08:55', periodType: 'LESSON', sortOrder: 3, lessonNumber: 3 },
  { id: -4, schoolId: 0, label: 'Period 4', startTime: '08:55', endTime: '09:30', periodType: 'LESSON', sortOrder: 4, lessonNumber: 4 },
  { id: -5, schoolId: 0, label: 'Period 5', startTime: '09:30', endTime: '10:05', periodType: 'LESSON', sortOrder: 5, lessonNumber: 5 },
  { id: -6, schoolId: 0, label: 'Break',    startTime: '10:05', endTime: '10:40', periodType: 'BREAK',  sortOrder: 6, lessonNumber: null },
  { id: -7, schoolId: 0, label: 'Period 6', startTime: '10:40', endTime: '11:10', periodType: 'LESSON', sortOrder: 7, lessonNumber: 6 },
  { id: -8, schoolId: 0, label: 'Period 7', startTime: '11:10', endTime: '11:45', periodType: 'LESSON', sortOrder: 8, lessonNumber: 7 },
  { id: -9, schoolId: 0, label: 'Period 8', startTime: '11:45', endTime: '12:20', periodType: 'LESSON', sortOrder: 9, lessonNumber: 8 },
  { id: -10, schoolId: 0, label: 'Period 9', startTime: '12:20', endTime: '12:55', periodType: 'LESSON', sortOrder: 10, lessonNumber: 9 },
];

const BREAK_LETTERS = ['B', 'R', 'E', 'A', 'K'];

export function TimetableScreen({ initialTab = 'CLASSES' }: TimetableScreenProps) {
  const { colors, isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<'CLASSES' | 'TARGETS'>(initialTab);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);

  // Target modal state
  const [targetModalVisible, setTargetModalVisible] = useState(false);
  const [editingTargetId, setEditingTargetId] = useState<number | null>(null);
  const [targetClassId, setTargetClassId] = useState<number | null>(null);
  const [targetSubjectId, setTargetSubjectId] = useState<number | null>(null);
  const [weeklyInput, setWeeklyInput] = useState('3');
  const [monthlyInput, setMonthlyInput] = useState('12');
  const [termlyInput, setTermlyInput] = useState('36');
  const [savingTarget, setSavingTarget] = useState(false);

  // Cell detail pop-up modal state
  const [detailSlot, setDetailSlot] = useState<TimetableSlotResponse | null>(null);

  // Timetable slot edit/create modal state
  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);
  const [slotClassId, setSlotClassId] = useState<number | null>(null);
  const [slotSubjectId, setSlotSubjectId] = useState<number | null>(null);
  const [slotSecondarySubjectId, setSlotSecondarySubjectId] = useState<number | null>(null);
  const [slotTeacherId, setSlotTeacherId] = useState<number | undefined>(undefined);
  const [slotDay, setSlotDay] = useState<string>('MONDAY');
  const [slotPeriod, setSlotPeriod] = useState<number>(1);
  const [slotRoom, setSlotRoom] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const { data, loading, refreshing, error, refresh } = useApi(async () => {
    const [classes, subjects, teachers, targets, slots, periods] = await Promise.all([
      academicsApi.getClasses(true),
      academicsApi.getSubjects(true),
      seniorMasterApi.listTeachers(),
      seniorMasterApi.listTargets(),
      seniorMasterApi.listTimetable(),
      schoolPeriodsApi.list().catch(() => [] as SchoolPeriodItem[]),
    ]);
    return { classes, subjects, teachers, targets, slots, periods };
  }, []);

  const schoolPeriods = useMemo(
    () => (data?.periods && data.periods.length > 0 ? data.periods : DEFAULT_SCHOOL_PERIODS),
    [data]
  );

  const teachablePeriods = useMemo(
    () => schoolPeriods.filter((p) => p.periodType === 'LESSON' || p.periodType === 'FREE'),
    [schoolPeriods]
  );

  const PERIOD_TIME_MAP = useMemo<Record<number, string>>(
    () =>
      Object.fromEntries(
        teachablePeriods.map((p, idx) => [p.lessonNumber ?? idx + 1, `${p.startTime}–${p.endTime}`])
      ),
    [teachablePeriods]
  );

  // Default to first class once classes load
  useEffect(() => {
    if (data?.classes.length && selectedClassId === null) {
      setSelectedClassId(data.classes[0].id);
    }
  }, [data, selectedClassId]);

  const selectedClass = useMemo(
    () => (data?.classes ?? []).find((c) => c.id === selectedClassId) ?? data?.classes[0] ?? null,
    [data, selectedClassId]
  );

  // Lookup map for the selected class: `${dayOfWeek}:${periodNumber}` -> TimetableSlotResponse
  const classSlotMap = useMemo(() => {
    const map = new Map<string, TimetableSlotResponse>();
    if (!selectedClass || !data?.slots) return map;
    for (const slot of data.slots) {
      if (slot.classId === selectedClass.id) {
        map.set(`${slot.dayOfWeek}:${slot.periodNumber}`, slot);
      }
    }
    return map;
  }, [data, selectedClass]);

  const openNewTargetModal = (existing?: ExerciseTargetResponse) => {
    setFormError(null);
    if (existing) {
      setEditingTargetId(existing.id);
      setTargetClassId(existing.classId);
      setTargetSubjectId(existing.subjectId);
      setWeeklyInput(String(existing.weeklyTarget));
      setMonthlyInput(String(existing.monthlyTarget));
      setTermlyInput(String(existing.termlyTarget));
    } else {
      setEditingTargetId(null);
      setTargetClassId(selectedClass?.id ?? data?.classes[0]?.id ?? null);
      setTargetSubjectId(data?.subjects[0]?.id ?? null);
      setWeeklyInput('3');
      setMonthlyInput('12');
      setTermlyInput('36');
    }
    setTargetModalVisible(true);
  };

  const handleWeeklyChange = (text: string) => {
    setWeeklyInput(text);
    const num = Number(text.trim());
    if (Number.isInteger(num) && num > 0) {
      setMonthlyInput(String(num * 4));
      setTermlyInput(String(num * 12));
    }
  };

  const handleSaveTarget = async () => {
    if (!targetClassId || !targetSubjectId) {
      setFormError('Select both a class and a subject.');
      return;
    }
    const weekly = Number(weeklyInput.trim());
    const monthly = Number(monthlyInput.trim());
    const termly = Number(termlyInput.trim());
    if (!Number.isInteger(weekly) || weekly <= 0) {
      setFormError('Enter a valid positive weekly target.');
      return;
    }
    setSavingTarget(true);
    setFormError(null);
    try {
      const payload = {
        classId: targetClassId,
        subjectId: targetSubjectId,
        weeklyTarget: weekly,
        monthlyTarget: Number.isInteger(monthly) && monthly > 0 ? monthly : weekly * 4,
        termlyTarget: Number.isInteger(termly) && termly > 0 ? termly : weekly * 12,
      };
      const saved = editingTargetId
        ? await seniorMasterApi.updateTarget(editingTargetId, payload)
        : await seniorMasterApi.createTarget(payload);
      setTargetModalVisible(false);
      setNotice(
        `Saved ${saved.className} ${saved.subjectName}: ${saved.weeklyTarget}/wk · ${saved.monthlyTarget}/mo · ${saved.termlyTarget}/term.`
      );
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save target.');
    } finally {
      setSavingTarget(false);
    }
  };

  const openSlotModal = (
    existing?: TimetableSlotResponse,
    preset?: { classId: number; dayOfWeek: string; periodNumber: number }
  ) => {
    setFormError(null);
    setDetailSlot(null);
    if (existing) {
      setEditingSlotId(existing.id);
      setSlotClassId(existing.classId);
      setSlotSubjectId(existing.subjectId);
      setSlotSecondarySubjectId(existing.secondarySubjectId ?? null);
      setSlotTeacherId(existing.teacherId ?? undefined);
      setSlotDay(existing.dayOfWeek);
      setSlotPeriod(existing.periodNumber);
      setSlotRoom(existing.room ?? '');
    } else {
      setEditingSlotId(null);
      setSlotClassId(preset?.classId ?? selectedClass?.id ?? data?.classes[0]?.id ?? null);
      setSlotSubjectId(data?.subjects[0]?.id ?? null);
      setSlotSecondarySubjectId(null);
      setSlotTeacherId(data?.teachers[0]?.userId);
      setSlotDay(preset?.dayOfWeek ?? 'MONDAY');
      setSlotPeriod(preset?.periodNumber ?? 1);
      setSlotRoom('');
    }
    setSlotModalVisible(true);
  };

  const handleCellPress = (dayKey: string, periodNumber: number) => {
    const existing = classSlotMap.get(`${dayKey}:${periodNumber}`);
    if (existing) {
      setDetailSlot(existing);
    } else if (selectedClass) {
      openSlotModal(undefined, {
        classId: selectedClass.id,
        dayOfWeek: dayKey,
        periodNumber,
      });
    }
  };

  const handleSaveSlot = async () => {
    if (!slotClassId || !slotSubjectId) {
      setFormError('Select both a class and a subject.');
      return;
    }
    setSavingSlot(true);
    setFormError(null);
    try {
      const payload = {
        classId: slotClassId,
        subjectId: slotSubjectId,
        secondarySubjectId:
          slotSecondarySubjectId && slotSecondarySubjectId !== slotSubjectId
            ? slotSecondarySubjectId
            : null,
        teacherId: slotTeacherId,
        dayOfWeek: slotDay,
        periodNumber: slotPeriod,
        room: slotRoom.trim() || undefined,
      };
      const saved = editingSlotId
        ? await seniorMasterApi.updateTimetableSlot(editingSlotId, payload)
        : await seniorMasterApi.createTimetableSlot(payload);
      setSlotModalVisible(false);
      setNotice(
        `Saved ${saved.className} ${saved.dayOfWeek.slice(0, 3)} P${saved.periodNumber} · ${saved.displayCode}.`
      );
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    } finally {
      setSavingSlot(false);
    }
  };

  const breakBg = colors.primaryTintBg;
  const breakText = colors.primaryColor;
  const headerCellBg = isDark ? '#1F1F1F' : '#F3F4F6';
  const cellBg = isDark ? '#141414' : '#FFFFFF';
  const parallelCellBg = isDark ? '#1E1B16' : '#FFF7ED';

  const renderPeriodCell = (dayKey: string, periodNum: number) => {
    const slot = classSlotMap.get(`${dayKey}:${periodNum}`);
    const code = slot ? slot.displayCode || slot.subjectCode : '';
    const isParallel = Boolean(slot?.secondarySubjectId || code.includes('/'));

    return (
      <Pressable
        key={`${dayKey}-${periodNum}`}
        onPress={() => handleCellPress(dayKey, periodNum)}
        style={({ pressed }) => [
          styles.gridCell,
          {
            backgroundColor: slot ? (isParallel ? parallelCellBg : cellBg) : colors.card,
            borderColor: colors.border,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        {slot ? (
          <Text
            style={[
              styles.cellCodeText,
              { color: isParallel ? '#EA580C' : colors.textPrimary },
            ]}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {code}
          </Text>
        ) : (
          <Text style={[styles.emptyCellText, { color: colors.textSecondary }]}>+</Text>
        )}
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.rowBetween}>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary, flex: 1 }]}>
            Timetable &amp; Targets
          </Text>
          <Pressable
            onPress={() => (activeTab === 'CLASSES' ? openSlotModal() : openNewTargetModal())}
            style={[styles.addBtn, { backgroundColor: colors.primaryButtonBg }]}
          >
            <Ionicons name="add" size={16} color={colors.primaryButtonText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '600' }]}>
              {activeTab === 'CLASSES' ? 'Add Slot' : 'Set Target'}
            </Text>
          </Pressable>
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

        {/* Mutually Exclusive Segmented Toggle: Classes | Targets */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => setActiveTab('CLASSES')}
            style={[
              styles.segmentBtn,
              activeTab === 'CLASSES' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: activeTab === 'CLASSES' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '700',
                },
              ]}
            >
              Classes · {data?.classes.length ?? 0}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab('TARGETS')}
            style={[
              styles.segmentBtn,
              activeTab === 'TARGETS' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: activeTab === 'TARGETS' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '700',
                },
              ]}
            >
              Targets · {data?.targets.length ?? 0}
            </Text>
          </Pressable>
        </View>

        {loading && !data ? (
          <SkeletonCard height={220} />
        ) : activeTab === 'CLASSES' ? (
          <>
            {/* Horizontal Class Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {(data?.classes ?? []).map((cls) => {
                const active = selectedClass?.id === cls.id;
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
                        {
                          color: active ? colors.primaryButtonText : colors.textPrimary,
                          fontWeight: active ? '700' : '500',
                        },
                      ]}
                    >
                      {cls.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {selectedClass ? (
              <View
                style={[
                  styles.gridCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.gridHeaderMeta}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {selectedClass.displayName} Master Timetable
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Tap any cell to view teacher or reassign · Break 10:05–10:40
                    </Text>
                  </View>
                  <Text style={[styles.slotCountBadge, { color: colors.textSecondary }]}>
                    {classSlotMap.size}/45
                  </Text>
                </View>

                {/* Horizontal Scrollable 9-Period Grid */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator
                  contentContainerStyle={styles.gridScrollContent}
                >
                  <View style={[styles.tableWrap, { borderColor: colors.border }]}>
                    {/* Column Header Row */}
                    <View style={styles.tableRow}>
                      <View
                        style={[
                          styles.dayHeaderCell,
                          { backgroundColor: headerCellBg, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>DAY</Text>
                      </View>

                      {schoolPeriods.map((p) => {
                        const isTeachable = p.periodType === 'LESSON' || p.periodType === 'FREE';
                        if (isTeachable) {
                          return (
                            <View
                              key={p.id}
                              style={[
                                styles.periodHeaderCell,
                                { backgroundColor: headerCellBg, borderColor: colors.border },
                              ]}
                            >
                              <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                                {p.label}
                              </Text>
                              <Text style={[styles.headerTime, { color: colors.textSecondary }]}>
                                {p.startTime}–{p.endTime}
                              </Text>
                            </View>
                          );
                        }
                        const shortBlock = p.label.slice(0, 3).toUpperCase();
                        return (
                          <View
                            key={p.id}
                            style={[
                              styles.breakHeaderCell,
                              { backgroundColor: breakBg, borderColor: colors.border },
                            ]}
                          >
                            <Text style={[styles.breakHeaderTitle, { color: breakText }]}>
                              {shortBlock}
                            </Text>
                            <Text style={[styles.breakHeaderTime, { color: breakText }]}>
                              {p.startTime}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* MON - FRI Rows */}
                    {DAYS.map((day, rowIdx) => (
                      <View key={day.key} style={styles.tableRow}>
                        <View
                          style={[
                            styles.dayCell,
                            { backgroundColor: headerCellBg, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.dayText, { color: colors.textPrimary }]}>
                            {day.short}
                          </Text>
                        </View>

                        {schoolPeriods.map((p) => {
                          const isTeachable = p.periodType === 'LESSON' || p.periodType === 'FREE';
                          if (isTeachable) {
                            return renderPeriodCell(day.key, p.lessonNumber ?? p.sortOrder);
                          }
                          const letters = p.label.toUpperCase().replace(/[^A-Z]/g, '');
                          const letter = letters[rowIdx] ?? BREAK_LETTERS[rowIdx] ?? '·';
                          return (
                            <View
                              key={`${day.key}-${p.id}`}
                              style={[
                                styles.breakCell,
                                { backgroundColor: breakBg, borderColor: colors.border },
                              ]}
                            >
                              <Text style={[styles.breakLetter, { color: breakText }]}>
                                {letter}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            ) : (
              <EmptyState
                icon="calendar-outline"
                title="No active classes found"
                description="Add classes first to build the master timetable."
              />
            )}
          </>
        ) : !data || data.targets.length === 0 ? (
          <EmptyState
            icon="flag-outline"
            title="No exercise targets yet"
            description="Define weekly, monthly, and termly exercise quotas per Form and Subject."
            actionLabel="Set Target"
            onAction={() => openNewTargetModal()}
          />
        ) : (
          data.targets.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => openNewTargetModal(t)}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                  {t.className} · {t.subjectName}
                </Text>
                <Ionicons name="create-outline" size={18} color={colors.textSecondary} />
              </View>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {t.weeklyTarget} weekly · {t.monthlyTarget} monthly · {t.termlyTarget} termly
              </Text>
            </Pressable>
          ))
        )}
      </View>

      {/* CELL DETAIL POP-UP MODAL */}
      <Modal
        visible={detailSlot !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailSlot(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDetailSlot(null)} />
          {detailSlot ? (
            <View
              style={[
                styles.detailModalCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {detailSlot.className} · {detailSlot.dayOfWeek.slice(0, 3)} · P
                    {detailSlot.periodNumber} (
                    {detailSlot.startTime && detailSlot.endTime
                      ? `${detailSlot.startTime}–${detailSlot.endTime}`
                      : PERIOD_TIME_MAP[detailSlot.periodNumber] ?? ''}
                    )
                  </Text>
                  <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary, marginTop: 2 }]}>
                    {detailSlot.displayCode || detailSlot.subjectCode}
                  </Text>
                </View>
                <Pressable onPress={() => setDetailSlot(null)}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.detailInfoBox,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
                  <Text
                    style={[
                      TYPOGRAPHY.body,
                      { color: colors.textPrimary, fontWeight: '600', flex: 1, textAlign: 'right' },
                    ]}
                  >
                    {detailSlot.subjectName}
                  </Text>
                </View>

                <View style={[styles.detailDivider, { backgroundColor: colors.border }]} />

                <View style={styles.detailRow}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Teacher</Text>
                  <Text
                    style={[
                      TYPOGRAPHY.body,
                      { color: colors.textPrimary, fontWeight: '600', flex: 1, textAlign: 'right' },
                    ]}
                  >
                    {detailSlot.teacherName}
                  </Text>
                </View>

                {detailSlot.room ? (
                  <>
                    <View style={[styles.detailDivider, { backgroundColor: colors.border }]} />
                    <View style={styles.detailRow}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Room</Text>
                      <Text
                        style={[
                          TYPOGRAPHY.body,
                          { color: colors.textPrimary, fontWeight: '600' },
                        ]}
                      >
                        {detailSlot.room}
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>

              <View style={styles.detailActions}>
                <Pressable
                  onPress={() => setDetailSlot(null)}
                  style={[
                    styles.secondaryBtn,
                    { borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                    Close
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => openSlotModal(detailSlot)}
                  style={[styles.primaryBtn, styles.flex, { backgroundColor: colors.primaryButtonBg }]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.primaryButtonText, fontWeight: '700' },
                    ]}
                  >
                    Edit / Reassign
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* SET / EDIT EXERCISE TARGET MODAL */}
      <Modal
        visible={targetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTargetModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setTargetModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {editingTargetId ? 'Edit Exercise Target' : 'Set Exercise Target'}
                </Text>
                <Pressable onPress={() => setTargetModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text>
              ) : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Class</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {(data?.classes ?? []).map((cls) => {
                  const active = targetClassId === cls.id;
                  return (
                    <Pressable
                      key={cls.id}
                      onPress={() => setTargetClassId(cls.id)}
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

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {(data?.subjects ?? []).map((subj) => {
                  const active = targetSubjectId === subj.id;
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => setTargetSubjectId(subj.id)}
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
                        {subj.name}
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
                    onChangeText={handleWeeklyChange}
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
                    Monthly (×4)
                  </Text>
                  <TextInput
                    value={monthlyInput}
                    onChangeText={setMonthlyInput}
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
                    Termly (×12)
                  </Text>
                  <TextInput
                    value={termlyInput}
                    onChangeText={setTermlyInput}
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
                disabled={savingTarget}
                onPress={() => void handleSaveTarget()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingTarget ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingTarget ? 'Saving...' : 'Save Target'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ADD / EDIT TIMETABLE SLOT MODAL */}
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
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {editingSlotId ? 'Edit Timetable Slot' : 'Assign Timetable Slot'}
                </Text>
                <Pressable onPress={() => setSlotModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text>
              ) : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Class</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {(data?.classes ?? []).map((cls) => {
                  const active = slotClassId === cls.id;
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

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Subject</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {(data?.subjects ?? []).map((subj) => {
                  const active = slotSubjectId === subj.id;
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => setSlotSubjectId(subj.id)}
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
                        {subj.code} · {subj.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Parallel / Option Subject (Optional, e.g. Lower 6)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                <Pressable
                  onPress={() => setSlotSecondarySubjectId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        slotSecondarySubjectId === null ? colors.primaryButtonBg : colors.background,
                      borderColor:
                        slotSecondarySubjectId === null ? colors.primaryButtonBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color:
                          slotSecondarySubjectId === null
                            ? colors.primaryButtonText
                            : colors.textPrimary,
                      },
                    ]}
                  >
                    None
                  </Text>
                </Pressable>
                {(data?.subjects ?? [])
                  .filter((subj) => subj.id !== slotSubjectId)
                  .map((subj) => {
                    const active = slotSecondarySubjectId === subj.id;
                    return (
                      <Pressable
                        key={subj.id}
                        onPress={() => setSlotSecondarySubjectId(subj.id)}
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
                          {subj.code}
                        </Text>
                      </Pressable>
                    );
                  })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Day</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {DAYS.map((day) => {
                  const active = slotDay === day.key;
                  return (
                    <Pressable
                      key={day.key}
                      onPress={() => setSlotDay(day.key)}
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
                        {day.short}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Period</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {teachablePeriods.map((p, idx) => {
                  const num = p.lessonNumber ?? idx + 1;
                  const active = slotPeriod === num;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setSlotPeriod(num)}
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
                        {p.label} ({p.startTime}–{p.endTime})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {(data?.teachers ?? []).length > 0 ? (
                <>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Teacher</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                  >
                    {(data?.teachers ?? []).map((t) => {
                      const active = slotTeacherId === t.userId;
                      return (
                        <Pressable
                          key={t.userId}
                          onPress={() => setSlotTeacherId(active ? undefined : t.userId)}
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
                </>
              ) : null}

              <TextInput
                value={slotRoom}
                onChangeText={setSlotRoom}
                placeholder="Room (optional, e.g. Sci Lab, Rm 1A)"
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
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    maxWidth: 680,
    alignSelf: 'center',
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flex: { flex: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.full,
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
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
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  gridCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 12,
    gap: 10,
  },
  gridHeaderMeta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  slotCountBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  gridScrollContent: {
    paddingBottom: 6,
  },
  tableWrap: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
  },
  dayHeaderCell: {
    width: 48,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  periodHeaderCell: {
    width: 68,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  breakHeaderCell: {
    width: 34,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerTime: {
    fontSize: 9,
    marginTop: 2,
  },
  breakHeaderTitle: {
    fontSize: 9,
    fontWeight: '800',
  },
  breakHeaderTime: {
    fontSize: 8,
    marginTop: 1,
  },
  dayCell: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  dayText: {
    fontSize: 11,
    fontWeight: '700',
  },
  gridCell: {
    width: 68,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  cellCodeText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyCellText: {
    fontSize: 14,
    fontWeight: '500',
  },
  breakCell: {
    width: 34,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
  },
  breakLetter: {
    fontSize: 11,
    fontWeight: '800',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  detailModalCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
    gap: 14,
  },
  detailInfoBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailDivider: {
    height: 1,
  },
  detailActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '86%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  modalScroll: {
    padding: 16,
    gap: 10,
  },
  quotaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    marginTop: 4,
  },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: RADII.md,
    marginTop: 4,
  },
});
