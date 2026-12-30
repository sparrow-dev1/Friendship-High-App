import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { academicsApi, attendanceApi, authApi, financeApi, headApi, marksApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { AppRole, formatRoleLabel } from '../auth/roleTabs';
import { ErrorBanner } from '../components/ErrorBanner';
import { OfflineBanner } from '../components/OfflineBanner';
import { HomeWireframeSkeleton } from '../components/SkeletonCard';
import { SummaryCard } from '../components/SummaryCard';
import { useApi } from '../hooks/useApi';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';

interface HomeSummaryData {
  topLeft: { title: string; value: string; subtitle: string };
  topRight: { title: string; value: string; subtitle: string };
  wide: { title: string; value: string; subtitle: string };
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatMoney(currency: 'USD' | 'ZiG', amount: number): string {
  const formatted = Number(amount || 0).toFixed(2);
  return currency === 'USD' ? `$${formatted}` : `ZiG ${formatted}`;
}

async function fetchRoleHomeSummary(role: AppRole, fullName: string): Promise<HomeSummaryData> {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN': {
      return {
        topLeft: {
          title: 'System Role',
          value: 'Admin',
          subtitle: fullName || 'System Administrator',
        },
        topRight: {
          title: 'Support Queue',
          value: 'Active',
          subtitle: 'Manage resets & staff issues',
        },
        wide: {
          title: 'Administration Portal',
          value: 'Ready',
          subtitle: 'Use the Requests and Users tabs to resolve staff issues.',
        },
      };
    }

    case 'HEAD': {
      const progress = await headApi.getMarksProgress();
      return {
        topLeft: {
          title: 'Marks Progress',
          value: `${progress.overallCompletionPct}%`,
          subtitle: `${progress.totalClasses} active classes`,
        },
        topRight: {
          title: 'Staff & Students',
          value: `${progress.totalStaff} Staff`,
          subtitle: `${progress.activeStudents} active students`,
        },
        wide: {
          title: 'Exercises vs. End-of-Term',
          value: `${progress.exerciseCompletionPct}% Exercises · ${progress.endOfTermCompletionPct}% End-of-Term`,
          subtitle: `${progress.termName}${progress.academicYearName ? ` (${progress.academicYearName})` : ''} · ${progress.exerciseAssessmentsTotal} exercises, ${progress.endOfTermAssessmentsTotal} end-of-term papers.`,
        },
      };
    }

    case 'DEPUTY_HEAD':
    case 'DEPUTY': {
      const [hodApproved, submitted, terms, classes] = await Promise.all([
        marksApi.listAssessments({ status: 'HOD_APPROVED' }),
        marksApi.listAssessments({ status: 'SUBMITTED' }),
        academicsApi.getTerms(),
        academicsApi.getClasses(true),
      ]);
      const currentTerm = terms.find((t) => t.current) ?? terms[0];
      return {
        topLeft: {
          title: 'Awaiting Publish',
          value: String(hodApproved.length),
          subtitle: 'HOD-approved assessments',
        },
        topRight: {
          title: 'Pending Review',
          value: String(submitted.length),
          subtitle: 'Submitted by teachers',
        },
        wide: {
          title: 'School Status',
          value: currentTerm ? `${currentTerm.name} (${currentTerm.academicYearName})` : 'Active Term',
          subtitle: `${classes.length} active classes connected to live backend.`,
        },
      };
    }

    case 'ACCOUNTANT':
    case 'BURSAR': {
      const daily = await financeApi.getDailySummary();
      const usd = daily.currencies.find((c) => c.currency === 'USD');
      const zig = daily.currencies.find((c) => c.currency === 'ZiG');
      const pendingCount = (usd?.pendingCapturedCount ?? 0) + (zig?.pendingCapturedCount ?? 0);

      return {
        topLeft: {
          title: 'USD Net Today',
          value: formatMoney('USD', usd?.netCollected ?? 0),
          subtitle: `${usd?.verifiedCount ?? 0} verified receipts`,
        },
        topRight: {
          title: 'ZiG Net Today',
          value: formatMoney('ZiG', zig?.netCollected ?? 0),
          subtitle: `${zig?.verifiedCount ?? 0} verified receipts`,
        },
        wide: {
          title: 'Verification Queue',
          value: `${pendingCount} deposit${pendingCount === 1 ? '' : 's'} awaiting verification`,
          subtitle: `Pending USD: ${formatMoney('USD', usd?.pendingCapturedAmount ?? 0)}  |  Pending ZiG: ${formatMoney('ZiG', zig?.pendingCapturedAmount ?? 0)}`,
        },
      };
    }

    case 'ACCOUNTS_CLERK': {
      const pending = await financeApi.listPayments('PENDING_VERIFICATION');
      const pendingUsd = pending
        .filter((p) => p.currency === 'USD')
        .reduce((sum, p) => sum + Number(p.amount), 0);
      const pendingZig = pending
        .filter((p) => p.currency === 'ZiG')
        .reduce((sum, p) => sum + Number(p.amount), 0);

      return {
        topLeft: {
          title: 'Pending USD',
          value: formatMoney('USD', pendingUsd),
          subtitle: `${pending.filter((p) => p.currency === 'USD').length} captured deposits`,
        },
        topRight: {
          title: 'Pending ZiG',
          value: formatMoney('ZiG', pendingZig),
          subtitle: `${pending.filter((p) => p.currency === 'ZiG').length} captured deposits`,
        },
        wide: {
          title: 'Capture Queue Status',
          value: `${pending.length} payment${pending.length === 1 ? '' : 's'} awaiting Bursar sign-off`,
          subtitle: 'USD and ZiG ledgers are tracked strictly separately.',
        },
      };
    }

    case 'SENIOR_MASTER':
    case 'SENIOR_TEACHER':
    case 'SENIOR_WOMAN':
    case 'HOD': {
      const [submitted, terms] = await Promise.all([
        marksApi.listAssessments({ status: 'SUBMITTED' }),
        academicsApi.getTerms(),
      ]);
      const currentTerm = terms.find((t) => t.current) ?? terms[0];
      const atRisk = currentTerm
        ? await attendanceApi.getAtRiskAbsentees(currentTerm.id, 3)
        : [];

      return {
        topLeft: {
          title: 'Marks To Review',
          value: String(submitted.length),
          subtitle: 'Awaiting HOD approval',
        },
        topRight: {
          title: 'At-Risk Absences',
          value: String(atRisk.length),
          subtitle: '3+ unexcused absences',
        },
        wide: {
          title: 'Academic Term',
          value: currentTerm ? `${currentTerm.name} (${currentTerm.academicYearName})` : 'No active term',
          subtitle: 'Use REVIEW for mark approvals and ATTENDANCE for class registers.',
        },
      };
    }

    case 'TEACHER': {
      // Strictly NO finance endpoints for TEACHER
      const [assessments, classes, terms] = await Promise.all([
        marksApi.listAssessments(),
        academicsApi.getClasses(true),
        academicsApi.getTerms(),
      ]);
      const draftCount = assessments.filter((a) => a.status === 'DRAFT').length;
      const currentTerm = terms.find((t) => t.current) ?? terms[0];

      return {
        topLeft: {
          title: 'Assessments',
          value: String(assessments.length),
          subtitle: `${draftCount} in draft status`,
        },
        topRight: {
          title: 'Active Classes',
          value: String(classes.length),
          subtitle: currentTerm ? currentTerm.name : 'Current term',
        },
        wide: {
          title: 'Teaching Overview',
          value: currentTerm ? `${currentTerm.name} (${currentTerm.academicYearName})` : 'Classroom Ready',
          subtitle: 'Capture marks and AI comment drafts in MARKS, or daily roll call in REGISTER.',
        },
      };
    }

    case 'RECEPTIONIST': {
      // Strictly NO fees, BEAM, or marks endpoints for RECEPTIONIST
      const profile = await authApi.me();
      return {
        topLeft: {
          title: 'Front Desk',
          value: 'Online',
          subtitle: profile.username,
        },
        topRight: {
          title: 'Assistant Scope',
          value: 'Safe Mode',
          subtitle: 'General school info only',
        },
        wide: {
          title: 'Reception Desk Ready',
          value: profile.fullName || fullName,
          subtitle: 'Use ENROL to scan student enrolment forms and ASSIST for safe-mode enquiries.',
        },
      };
    }

    case 'PARENT':
    case 'STUDENT': {
      const profile = await authApi.me();
      return {
        topLeft: {
          title: 'Portal Role',
          value: formatRoleLabel(role),
          subtitle: profile.username,
        },
        topRight: {
          title: 'Access Status',
          value: 'Active',
          subtitle: 'Read-only verified data',
        },
        wide: {
          title: 'Friendship High Portal',
          value: profile.fullName || fullName,
          subtitle: 'Open REPORTS for published term report cards or FEES for USD & ZiG statements.',
        },
      };
    }
  }
}

/**
 * HomeScreen strictly matches our wireframe:
 * 1. Top row: 2 equal side-by-side summary cards
 * 2. Underneath: 1 full-width summary card
 * NO extra CTAs, NO floating buttons, NO promotional banners.
 */
export function HomeScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();

  const role = user?.primaryRole ?? 'STUDENT';
  const fullName = user?.fullName ?? '';

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(
    () => fetchRoleHomeSummary(role, fullName),
    [role, fullName]
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.caption, styles.roleTag, { color: colors.textSecondary }]}>
          {formatRoleLabel(role).toUpperCase()}
        </Text>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
          {getTimeGreeting()}, {fullName || 'Home'}
        </Text>
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {loading && !data ? (
        <HomeWireframeSkeleton />
      ) : data ? (
        <View style={styles.wireframe}>
          <View style={styles.topRow}>
            <SummaryCard
              title={data.topLeft.title}
              value={data.topLeft.value}
              subtitle={data.topLeft.subtitle}
            />
            <SummaryCard
              title={data.topRight.title}
              value={data.topRight.value}
              subtitle={data.topRight.subtitle}
            />
          </View>
          <SummaryCard
            wide
            title={data.wide.title}
            value={data.wide.value}
            subtitle={data.wide.subtitle}
          />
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
    gap: SPACING.lg,
  },
  header: {
    gap: SPACING.xs,
  },
  roleTag: {
    letterSpacing: 0.8,
  },
  wireframe: {
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
});
