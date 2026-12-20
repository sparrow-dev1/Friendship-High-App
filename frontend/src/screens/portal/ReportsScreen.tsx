import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { marksApi } from '../../api/endpoints';
import { TermReportCardResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

/**
 * Read-only published term report cards for PARENT / STUDENT roles.
 * Backend enforces ownership via @marksAccessGuard.canViewEnrollment.
 */
export function ReportsScreen() {
  const { colors } = useTheme();

  const [enrollmentIdInput, setEnrollmentIdInput] = useState('');
  const [report, setReport] = useState<TermReportCardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async () => {
    const id = Number(enrollmentIdInput.trim());
    if (!Number.isInteger(id) || id <= 0) {
      setError('Enter a valid numeric Enrollment ID.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const data = await marksApi.getTermReportCard(id, true);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report card.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Report Cards</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          View published term results and teacher comments.
        </Text>
      </View>

      <View style={styles.row}>
        <TextInput
          value={enrollmentIdInput}
          onChangeText={setEnrollmentIdInput}
          placeholder="Enrollment ID"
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
        <Pressable
          disabled={loading}
          onPress={() => void loadReport()}
          style={[
            styles.primaryBtn,
            { backgroundColor: colors.primaryButtonBg, opacity: loading ? 0.6 : 1 },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
            {loading ? 'Loading...' : 'Load Report'}
          </Text>
        </Pressable>
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void loadReport()} /> : null}
      {loading ? <SkeletonCard height={180} /> : null}

      {!loading && !report && !error ? (
        <EmptyState
          icon="document-text-outline"
          title="No report card loaded"
          description="Enter your student Enrollment ID to view published term results."
        />
      ) : null}

      {!loading && report ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            {report.studentName} ({report.admissionNumber})
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {report.className} · {report.termName} ({report.academicYearName})
          </Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
            Overall Average: {report.overallAverage ?? '—'}% · Grade: {report.overallGrade ?? '—'}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            Attendance: {report.daysPresent} present / {report.daysAbsent} absent / {report.daysLate}{' '}
            late
          </Text>

          <View style={[styles.divider, { borderColor: colors.border }]} />

          {report.subjects.map((sub) => (
            <View key={sub.subjectId} style={styles.subjectRow}>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, flex: 1 }]}>
                {sub.subjectName}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {sub.weightedPercentage ?? '—'}% ({sub.grade ?? '—'})
              </Text>
            </View>
          ))}

          {report.formTeacherComment ? (
            <View style={[styles.commentBox, { borderColor: colors.border }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Form Teacher Comment
              </Text>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                {report.formTeacherComment}
              </Text>
            </View>
          ) : null}

          {report.headComment ? (
            <View style={[styles.commentBox, { borderColor: colors.border }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Head&apos;s Comment
              </Text>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                {report.headComment}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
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
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  primaryBtn: {
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  divider: {
    borderTopWidth: 1,
    marginVertical: SPACING.xs,
  },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
  commentBox: {
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    gap: 2,
  },
});
