import React, { useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { parentApi } from '../../api/endpoints';
import { ParentDashboardResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { NotificationBellButton } from '../../components/NotificationBellButton';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface ParentDashboardScreenProps {
  onPayFees: () => void;
}

export function ParentDashboardScreen({ onPayFees }: ParentDashboardScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi<ParentDashboardResponse>(
    () => parentApi.getDashboard(),
    [],
    'parent-dashboard'
  );

  const children = data?.children ?? [];
  useEffect(() => {
    if (children.length > 0 && (selectedStudentId === null || !children.some((c) => c.studentId === selectedStudentId))) {
      setSelectedStudentId(children[0].studentId);
    }
  }, [children, selectedStudentId]);

  const activeChild = children.find((c) => c.studentId === selectedStudentId) ?? children[0] ?? null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              PARENT PORTAL · {data?.schoolName ?? user?.schoolName ?? 'SCHOOL'}
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {data?.parentName ?? user?.fullName ?? 'Parent'}
            </Text>
          </View>
          <NotificationBellButton />
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {loading && !data ? (
          <View style={styles.stack}>
            <SkeletonCard height={110} />
            <SkeletonCard height={120} />
            <SkeletonCard height={160} />
          </View>
        ) : children.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="No linked students found"
            description="Ask your school administrator to link your phone number to your child's student profile."
          />
        ) : activeChild ? (
          <>
            {/* Multi-Child Selector Pills */}
            {children.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {children.map((child) => {
                  const active = child.studentId === activeChild.studentId;
                  return (
                    <Pressable
                      key={child.studentId}
                      onPress={() => setSelectedStudentId(child.studentId)}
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
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {child.fullName} ({child.className})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Child Identity Card */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {activeChild.fullName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {activeChild.className} · ID: {activeChild.admissionNumber}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {activeChild.termName}
                  </Text>
                </View>
                <Pressable
                  onPress={onPayFees}
                  style={[styles.payBtn, { backgroundColor: colors.primaryButtonBg }]}
                >
                  <Ionicons name="card-outline" size={15} color={colors.primaryButtonText} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                    Fees
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* 2x2 Read-Only Academic & Attendance Metrics */}
            <View style={styles.gridRow}>
              <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Attendance</Text>
                <Text style={[TYPOGRAPHY.metricValue, { color: colors.primaryColor }]}>
                  {activeChild.attendancePct}%
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {activeChild.presentDays} present · {activeChild.absentDays} absent
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Pass Rate</Text>
                <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                  {activeChild.passRatePct}%
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Graded assessments
                </Text>
              </View>
            </View>

            <View style={styles.gridRow}>
              <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Exercises</Text>
                <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                  {activeChild.exercisesPct}%
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Classwork logged
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Behaviour</Text>
                <Text style={[TYPOGRAPHY.metricValue, { color: colors.textPrimary }]}>
                  {activeChild.behaviourPct}%
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Conduct rating
                </Text>
              </View>
            </View>

            {/* Term Results */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Term Results ({activeChild.termResults.length})
              </Text>
              {activeChild.termResults.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No graded marks published for this term yet.
                </Text>
              ) : (
                activeChild.termResults.map((res, idx) => (
                  <View
                    key={`${res.subjectId}-${idx}`}
                    style={[
                      styles.resultRow,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                        {res.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {res.assessmentName} · {res.score}/{res.maxScore}
                      </Text>
                      {res.teacherComment ? (
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          Teacher: {res.teacherComment}
                        </Text>
                      ) : null}
                    </View>
                    <View style={[styles.gradeBadge, { backgroundColor: colors.pillBg }]}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.pillText, fontWeight: '700' }]}>
                        {res.percentage}% ({res.grade})
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </View>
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
  eyebrow: { letterSpacing: 0.7 },
  stack: { gap: SPACING.md },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: { flex: 1, gap: 2 },
  chipRow: { gap: SPACING.sm },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: 4,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: 8,
  },
  gradeBadge: {
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
