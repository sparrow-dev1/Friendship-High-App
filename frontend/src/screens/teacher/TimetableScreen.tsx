import React, { useMemo, useState } from 'react';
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
import { schoolPeriodsApi, teacherHodApi } from '../../api/endpoints';
import { SchoolPeriodItem, TeacherLessonItem } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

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

function shortClassLabel(className: string): string {
  return className
    .replace(/^Form\s+/i, 'F')
    .replace(/^Lower\s+6\s+/i, 'L6 ')
    .replace(/^Upper\s+6\s+/i, 'U6 ')
    .replace(/Commercials/i, 'Com')
    .replace(/Sciences/i, 'Sci');
}

export function TeacherTimetableScreen() {
  const { colors, isDark } = useTheme();
  const [selectedLesson, setSelectedLesson] = useState<TeacherLessonItem | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(
    async () => {
      const [today, periods] = await Promise.all([
        teacherHodApi.getTodayTimetable(),
        schoolPeriodsApi.list().catch(() => [] as SchoolPeriodItem[]),
      ]);
      return { ...today, periods };
    },
    [],
    'teacher-timetable'
  );

  const schoolPeriods = useMemo(
    () => (data?.periods && data.periods.length > 0 ? data.periods : DEFAULT_SCHOOL_PERIODS),
    [data]
  );

  const slotMap = useMemo(() => {
    const map = new Map<string, TeacherLessonItem>();
    for (const item of data?.weeklySlots ?? []) {
      map.set(`${item.dayOfWeek}:${item.periodNumber}`, item);
    }
    return map;
  }, [data]);

  const breakBg = colors.primaryTintBg;
  const breakText = colors.primaryColor;
  const headerCellBg = isDark ? '#1F1F1F' : '#F3F4F6';
  const cellBg = isDark ? '#141414' : '#FFFFFF';
  const todayHighlightBg = isDark ? '#142B1D' : '#DCFCE7';
  const currentHighlightBg = colors.primaryButtonBg;

  const renderCell = (dayKey: string, periodNum: number) => {
    const lesson = slotMap.get(`${dayKey}:${periodNum}`);
    const isToday = !data?.isWeekend && data?.todayDayOfWeek === dayKey;
    const isCurrentPeriod = isToday && data?.currentPeriodNumber === periodNum;

    return (
      <Pressable
        key={`${dayKey}-${periodNum}`}
        disabled={!lesson}
        onPress={() => lesson && setSelectedLesson(lesson)}
        style={({ pressed }) => [
          styles.gridCell,
          {
            backgroundColor: isCurrentPeriod
              ? currentHighlightBg
              : lesson
                ? isToday
                  ? todayHighlightBg
                  : cellBg
                : colors.card,
            borderColor: isCurrentPeriod ? colors.primaryColor : colors.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        {lesson ? (
          <>
            <Text
              style={[
                styles.cellCode,
                { color: isCurrentPeriod ? colors.primaryButtonText : colors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {lesson.displayCode || lesson.subjectCode}
            </Text>
            <Text
              style={[
                styles.cellClass,
                { color: isCurrentPeriod ? '#FEE2E2' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {shortClassLabel(lesson.className)}
            </Text>
          </>
        ) : (
          <Text style={[styles.freeText, { color: colors.textSecondary }]}>Free</Text>
        )}
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>My Timetable</Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          Personal MON–FRI × P1–P9 schedule from the Master Timetable · Break 10:05–10:40
        </Text>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {loading && !data ? (
          <SkeletonCard height={220} />
        ) : !data || data.weeklySlots.length === 0 ? (
          <EmptyState
            icon="calendar-outline"
            title="No lessons assigned yet"
            description="Once the Senior Master assigns your periods on the Master Timetable, they will appear here."
          />
        ) : (
          <View
            style={[
              styles.gridCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: currentHighlightBg }]} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Current Period
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: todayHighlightBg }]} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Today</Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              contentContainerStyle={styles.gridScrollContent}
            >
              <View style={[styles.tableWrap, { borderColor: colors.border }]}>
                {/* Header Row */}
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
                    return (
                      <View
                        key={p.id}
                        style={[
                          styles.breakHeaderCell,
                          { backgroundColor: breakBg, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.breakHeaderTitle, { color: breakText }]}>
                          {p.label.slice(0, 3).toUpperCase()}
                        </Text>
                        <Text style={[styles.breakHeaderTime, { color: breakText }]}>
                          {p.startTime}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* MON - FRI Rows */}
                {DAYS.map((day, idx) => {
                  const isToday = !data.isWeekend && data.todayDayOfWeek === day.key;
                  return (
                    <View key={day.key} style={styles.tableRow}>
                      <View
                        style={[
                          styles.dayCell,
                          {
                            backgroundColor: isToday ? colors.primaryButtonBg : headerCellBg,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            { color: isToday ? colors.primaryButtonText : colors.textPrimary },
                          ]}
                        >
                          {day.short}
                        </Text>
                      </View>

                      {schoolPeriods.map((p) => {
                        const isTeachable = p.periodType === 'LESSON' || p.periodType === 'FREE';
                        if (isTeachable) {
                          return renderCell(day.key, p.lessonNumber ?? p.sortOrder);
                        }
                        const letters = p.label.toUpperCase().replace(/[^A-Z]/g, '');
                        const letter = letters[idx] ?? BREAK_LETTERS[idx] ?? '·';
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
                  );
                })}
              </View>
            </ScrollView>
          </View>
        )}
      </View>

      {/* LESSON DETAIL MODAL */}
      <Modal
        visible={selectedLesson !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedLesson(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedLesson(null)} />
          {selectedLesson ? (
            <View
              style={[
                styles.detailCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {selectedLesson.dayOfWeek.slice(0, 3)} · P{selectedLesson.periodNumber} (
                    {selectedLesson.startTime}–{selectedLesson.endTime})
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, marginTop: 2 }]}>
                    {selectedLesson.className} · {selectedLesson.displayCode}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedLesson(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                Subject: {selectedLesson.subjectName}
              </Text>
              {selectedLesson.room ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Room: {selectedLesson.room}
                </Text>
              ) : null}
              <Pressable
                onPress={() => setSelectedLesson(null)}
                style={[styles.closeBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  Done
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
    gap: 10,
  },
  gridCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 12,
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  gridScrollContent: {
    paddingBottom: 6,
  },
  tableWrap: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  tableRow: { flexDirection: 'row' },
  dayHeaderCell: {
    width: 48,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  periodHeaderCell: {
    width: 72,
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
  headerTitle: { fontSize: 11, fontWeight: '700' },
  headerTime: { fontSize: 9, marginTop: 2 },
  breakHeaderTitle: { fontSize: 9, fontWeight: '800' },
  breakHeaderTime: { fontSize: 8, marginTop: 1 },
  dayCell: {
    width: 48,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  dayText: { fontSize: 11, fontWeight: '700' },
  gridCell: {
    width: 72,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  cellCode: { fontSize: 11, fontWeight: '700' },
  cellClass: { fontSize: 9, marginTop: 2 },
  freeText: { fontSize: 10, opacity: 0.55 },
  breakCell: {
    width: 34,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
  },
  breakLetter: { fontSize: 11, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  detailCard: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flex: { flex: 1 },
  closeBtn: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: RADII.md,
    marginTop: 4,
  },
});
