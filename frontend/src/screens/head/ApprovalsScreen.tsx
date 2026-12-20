import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { marksApi } from '../../api/endpoints';
import { AssessmentResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface ApprovalsScreenProps {
  mode: 'APPROVALS' | 'REVIEW';
}

/**
 * Shared mark-workflow screen:
 * - HEAD / DEPUTY_HEAD ('APPROVALS'): approves SUBMITTED assessments & publishes HOD_APPROVED assessments.
 * - SENIOR_MASTER / HOD ('REVIEW'): reviews SUBMITTED assessments and approves or reopens them.
 */
export function ApprovalsScreen({ mode }: ApprovalsScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const canPublish =
    user?.primaryRole === 'HEAD' ||
    user?.primaryRole === 'DEPUTY_HEAD' ||
    user?.primaryRole === 'SENIOR_MASTER';

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(async () => {
    const all = await marksApi.listAssessments();
    if (mode === 'APPROVALS') {
      return all.filter((a) => a.status === 'HOD_APPROVED' || a.status === 'SUBMITTED');
    }
    return all.filter((a) => a.status === 'SUBMITTED' || a.status === 'HOD_APPROVED');
  }, [mode]);

  const runAction = async (id: number, fn: () => Promise<AssessmentResponse>) => {
    setActionError(null);
    setBusyId(id);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }: { item: AssessmentResponse }) => {
    const isBusy = busyId === item.id;
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.cardHeader}>
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
            {item.name}
          </Text>
          <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>{item.status}</Text>
          </View>
        </View>

        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          {item.className} · {item.subjectName} ({item.subjectCode})
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          {item.termName} · Max {item.maxScore} · Weight {item.weightPercentage}%
        </Text>

        <View style={styles.actions}>
          {item.status === 'SUBMITTED' ? (
            <Pressable
              disabled={isBusy}
              onPress={() => void runAction(item.id, () => marksApi.approveAssessment(item.id))}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primaryButtonBg, opacity: isBusy ? 0.6 : 1 },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                {isBusy ? 'Working...' : 'Approve'}
              </Text>
            </Pressable>
          ) : null}

          {item.status === 'HOD_APPROVED' && canPublish ? (
            <Pressable
              disabled={isBusy}
              onPress={() => void runAction(item.id, () => marksApi.publishAssessment(item.id))}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primaryButtonBg, opacity: isBusy ? 0.6 : 1 },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                {isBusy ? 'Working...' : 'Publish'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            disabled={isBusy}
            onPress={() =>
              void runAction(item.id, () =>
                marksApi.reopenAssessment(item.id, 'Returned for revision')
              )
            }
            style={[styles.secondaryBtn, { borderColor: colors.border, opacity: isBusy ? 0.6 : 1 }]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Reopen</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
          {mode === 'APPROVALS' ? 'Approvals' : 'Mark Review'}
        </Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          {mode === 'APPROVALS'
            ? 'Review and publish assessments to term report cards.'
            : 'Verify submitted class marks before publishing.'}
        </Text>
      </View>

      <FlatList
        data={data ?? []}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
        ListHeaderComponent={
          <>
            {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
            {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
            {actionError ? <ErrorBanner message={actionError} /> : null}
            {loading && !data ? (
              <View style={styles.skeletonGroup}>
                <SkeletonCard height={124} />
                <SkeletonCard height={124} />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          !loading && !error ? (
            <EmptyState
              icon="checkmark-done-outline"
              title="No assessments pending"
              description="All submitted assessments have been reviewed or published."
              actionLabel="Refresh Queue"
              onAction={() => void refresh()}
            />
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  listContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  skeletonGroup: {
    gap: SPACING.md,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryBtn: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
});
