import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminApi } from '../../api/endpoints';
import { SupportRequestItem } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { formatGreetingName } from '../../utils/nameUtils';
import { RegisterSchoolModal } from './RegisterSchoolModal';

export type AdminRequestQuickFilter = 'ALL' | 'PASSWORD_RESET' | 'SUPPORT_ISSUE' | 'RESOLVED';

interface AdminHomeScreenProps {
  onOpenRequests: (filterType?: AdminRequestQuickFilter, schoolId?: number | null) => void;
  onOpenUsers: (schoolId?: number | null) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatRequesterBadgeLine(req: SupportRequestItem): string {
  const who = req.requesterName?.trim() || req.requesterIdentifier;
  const school = req.schoolName?.trim() || 'Platform';
  const typeLabel =
    req.requestType === 'PASSWORD_RESET' ? 'Password Reset' : req.category || 'Staff Issue';
  return `${who} • ${school} • ${typeLabel}`;
}

export function AdminHomeScreen({ onOpenRequests, onOpenUsers }: AdminHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [registerModalVisible, setRegisterModalVisible] = useState(false);

  const { data, loading, refreshing, error, refresh } = useApi(
    () => adminApi.getDashboardSummary(),
    [],
    'super-admin-dashboard-summary'
  );

  const staffName = formatGreetingName(data?.adminName || user?.fullName, 'Super Admin');

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.headerBlock}>
          <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
            PLATFORM SUPER ADMIN
          </Text>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            {getTimeGreeting()}, {staffName}
          </Text>
        </View>

        {data?.maintenanceMode ? (
          <View
            style={[
              styles.maintenanceBanner,
              { backgroundColor: colors.warningBg, borderColor: colors.border },
            ]}
          >
            <Ionicons name="warning-outline" size={16} color={colors.warningText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.warningText, flex: 1 }]}>
              Maintenance Banner Active: {data.maintenanceBanner || 'Scheduled maintenance'}
            </Text>
          </View>
        ) : null}

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {loading && !data ? (
          <View style={styles.stack}>
            <SkeletonCard height={96} />
            <SkeletonCard height={96} />
            <SkeletonCard height={160} />
          </View>
        ) : data ? (
          <>
            {/* 2x2 KPI Grid — Row 1: Active Schools & Password Resets */}
            <View style={styles.gridRow}>
              <Pressable
                onPress={() => onOpenUsers(null)}
                style={({ pressed }) => [
                  styles.kpiCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Ionicons name="business-outline" size={18} color="#16A34A" />
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                  {data.activeSchools} / {data.totalSchools}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Active Schools ({data.totalSchools} Total)
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onOpenRequests('PASSWORD_RESET', null)}
                style={({ pressed }) => [
                  styles.kpiCard,
                  {
                    backgroundColor: colors.card,
                    borderColor:
                      data.pendingPasswordResets > 0 ? colors.primaryColor : colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Ionicons name="key-outline" size={18} color={colors.primaryColor} />
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                  {data.pendingPasswordResets}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Password Resets
                </Text>
              </Pressable>
            </View>

            {/* 2x2 KPI Grid — Row 2: Open Support Tickets & Total Active Users */}
            <View style={styles.gridRow}>
              <Pressable
                onPress={() => onOpenRequests('SUPPORT_ISSUE', null)}
                style={({ pressed }) => [
                  styles.kpiCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: data.openStaffIssues > 0 ? '#EA580C' : colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Ionicons name="construct-outline" size={18} color="#EA580C" />
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                  {data.openStaffIssues}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Open Support Tickets
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onOpenUsers(null)}
                style={({ pressed }) => [
                  styles.kpiCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Ionicons name="people-outline" size={18} color={colors.activeTab} />
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                  {data.totalActiveUsers}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Total Active Users ({data.totalUsers} reg.)
                </Text>
              </Pressable>
            </View>

            {/* Primary Action Row */}
            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => setRegisterModalVisible(true)}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.primaryButtonText} />
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  + Register School
                </Text>
              </Pressable>

              <Pressable
                onPress={() => onOpenRequests('ALL', null)}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="mail-unread-outline" size={17} color={colors.textPrimary} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                  Open Support Queue
                </Text>
              </Pressable>
            </View>

            {/* Pending Cross-School Staff Requests Card */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Pending Staff Requests
                </Text>
                <Pressable onPress={() => onOpenRequests('ALL', null)}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '600' }]}>
                    View All
                  </Text>
                </Pressable>
              </View>

              {data.recentOpenRequests.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  All caught up — no open password resets or support tickets across any school.
                </Text>
              ) : (
                data.recentOpenRequests.map((req) => {
                  const isReset = req.requestType === 'PASSWORD_RESET';
                  return (
                    <Pressable
                      key={req.id}
                      onPress={() =>
                        onOpenRequests(
                          isReset ? 'PASSWORD_RESET' : 'SUPPORT_ISSUE',
                          req.schoolId ?? null
                        )
                      }
                      style={[styles.requestRow, { borderTopColor: colors.border }]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={styles.badgeRow}>
                          {req.schoolName ? (
                            <View
                              style={[
                                styles.schoolBadge,
                                { backgroundColor: colors.pillBg, borderColor: colors.border },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.schoolBadgeText,
                                  { color: colors.pillText },
                                ]}
                                numberOfLines={1}
                              >
                                {req.schoolName}
                              </Text>
                            </View>
                          ) : null}
                          <Text
                            style={[
                              TYPOGRAPHY.caption,
                              {
                                color: isReset ? colors.primaryColor : '#EA580C',
                                fontWeight: '700',
                              },
                            ]}
                          >
                            {isReset ? 'Password Reset' : req.category}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={15} color={colors.textSecondary} />
                      </View>

                      <Text
                        style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}
                        numberOfLines={1}
                      >
                        {formatRequesterBadgeLine(req)}
                      </Text>

                      <Text
                        style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                        numberOfLines={2}
                      >
                        {req.description || req.subject}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        ) : null}
      </View>

      <RegisterSchoolModal
        visible={registerModalVisible}
        onClose={() => setRegisterModalVisible(false)}
        onRegistered={() => {
          void refresh();
        }}
      />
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
  headerBlock: { gap: 2 },
  eyebrow: { letterSpacing: 0.8, fontWeight: '700' },
  maintenanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  stack: { gap: SPACING.sm },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  redActionBtn: {
    backgroundColor: '#DC2626',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  requestRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  schoolBadge: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  schoolBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
