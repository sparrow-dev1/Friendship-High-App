import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { academicsApi, attendanceApi } from '../../api/endpoints';
import {
  AtRiskAbsenteeResponse,
  AttendanceStatus,
  EnrollmentResponse,
  SchoolClassResponse,
  TermResponse,
} from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface AttendanceScreenProps {
  mode: 'REGISTER' | 'ATTENDANCE';
}

const STATUSES: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface AttendanceBootstrap {
  term: TermResponse | null;
  classes: SchoolClassResponse[];
  atRisk: AtRiskAbsenteeResponse[];
}

export function AttendanceScreen({ mode }: AttendanceScreenProps) {
  const { colors } = useTheme();
  const [selectedClass, setSelectedClass] = useState<SchoolClassResponse | null>(null);
  const [roster, setRoster] = useState<EnrollmentResponse[]>([]);
  const [statusMap, setStatusMap] = useState<Record<number, AttendanceStatus>>({});
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi<AttendanceBootstrap>(
    async () => {
      const [terms, classes] = await Promise.all([
        academicsApi.getTerms(),
        academicsApi.getClasses(true),
      ]);
      const term = terms.find((t) => t.current) ?? terms[0] ?? null;
      const atRisk = term ? await attendanceApi.getAtRiskAbsentees(term.id, 3) : [];
      return { term, classes, atRisk };
    },
    [mode]
  );

  const loadClassRegister = async (cls: SchoolClassResponse) => {
    if (!data?.term) return;
    setSelectedClass(cls);
    setActionError(null);
    setNotice(null);
    setLoadingRoster(true);

    try {
      const [enrollments, existing] = await Promise.all([
        academicsApi.getEnrollments(data.term.id, cls.id),
        attendanceApi.getClassRegister(cls.id, data.term.id, todayIso()),
      ]);
      setRoster(enrollments);
      const nextMap: Record<number, AttendanceStatus> = {};
      for (const e of enrollments) {
        const match = existing.find((rec) => rec.enrollmentId === e.id);
        nextMap[e.id] = match ? match.status : 'PRESENT';
      }
      setStatusMap(nextMap);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load class register.');
    } finally {
      setLoadingRoster(false);
    }
  };

  const handleSaveRegister = async () => {
    if (!selectedClass || !data?.term || roster.length === 0) return;
    setActionError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await attendanceApi.recordBulkAttendance({
        classId: selectedClass.id,
        termId: data.term.id,
        attendanceDate: todayIso(),
        records: roster.map((e) => ({
          enrollmentId: e.id,
          status: statusMap[e.id] ?? 'PRESENT',
        })),
      });
      setNotice(
        `Register saved for ${selectedClass.displayName} (${res.createdCount} created, ${res.updatedCount} updated).`
      );
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
          {mode === 'REGISTER' ? 'Daily Register' : 'Attendance Overview'}
        </Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          {data?.term
            ? `${data.term.name} · ${todayIso()}`
            : 'Select a class to view or mark attendance.'}
        </Text>
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {actionError ? <ErrorBanner message={actionError} onRetry={() => setActionError(null)} /> : null}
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
        <SkeletonCard height={130} />
      ) : (
        <>
          {/* Class Selector */}
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>Classes</Text>
          {!data || data.classes.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No active classes"
              description="Active classes for the current term will appear here."
              actionLabel="Refresh"
              onAction={() => void refresh()}
            />
          ) : (
            <View style={styles.chipsRow}>
              {data.classes.map((cls) => {
                const active = selectedClass?.id === cls.id;
                return (
                  <Pressable
                    key={cls.id}
                    onPress={() => void loadClassRegister(cls)}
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
            </View>
          )}

          {/* Selected Class Register */}
          {selectedClass ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {selectedClass.displayName} — {todayIso()}
              </Text>
              {loadingRoster ? (
                <SkeletonCard height={100} />
              ) : roster.length === 0 ? (
                <EmptyState
                  icon="people-outline"
                  title="No students enrolled"
                  description={`No active enrollments were found for ${selectedClass.displayName}.`}
                />
              ) : (
                <>
                  {roster.map((student) => {
                    const currentStatus = statusMap[student.id] ?? 'PRESENT';
                    return (
                      <View
                        key={student.id}
                        style={[styles.studentRow, { borderBottomColor: colors.border }]}
                      >
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                          {student.studentFullName} ({student.admissionNumber})
                        </Text>
                        <View style={styles.statusRow}>
                          {STATUSES.map((st) => {
                            const selected = currentStatus === st;
                            return (
                              <Pressable
                                key={st}
                                onPress={() =>
                                  setStatusMap((prev) => ({ ...prev, [student.id]: st }))
                                }
                                style={[
                                  styles.statusChip,
                                  {
                                    backgroundColor: selected
                                      ? colors.primaryButtonBg
                                      : colors.pillBg,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    TYPOGRAPHY.caption,
                                    {
                                      color: selected
                                        ? colors.primaryButtonText
                                        : colors.pillText,
                                    },
                                  ]}
                                >
                                  {st.slice(0, 3)}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}

                  <Pressable
                    disabled={saving}
                    onPress={() => void handleSaveRegister()}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.primaryButtonBg, opacity: saving ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                      {saving ? 'Saving Register...' : 'Save Attendance Register'}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          ) : null}

          {/* At-Risk Absentees (especially useful for SENIOR_MASTER / HOD) */}
          {mode === 'ATTENDANCE' && data ? (
            <View style={styles.section}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                At-Risk Absentees ({data.atRisk.length})
              </Text>
              {data.atRisk.length === 0 ? (
                <EmptyState
                  icon="calendar-outline"
                  title="No at-risk absences"
                  description="No students currently have 3 or more unexcused absences this term."
                />
              ) : (
                data.atRisk.map((item) => (
                  <View
                    key={item.enrollmentId}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {item.studentName} · {item.className}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                      {item.unexcusedAbsences} unexcused absences ({item.totalDaysRecorded} days
                      recorded)
                    </Text>
                  </View>
                ))
              )}
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  header: {
    gap: SPACING.xs,
  },
  section: {
    gap: SPACING.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  studentRow: {
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACING.xs,
  },
  statusRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  statusChip: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.sm,
  },
  primaryBtn: {
    marginTop: SPACING.xs,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
});
