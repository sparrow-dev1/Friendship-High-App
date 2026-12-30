import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import { getTabsForRole, isHeadOrDeputyRole, isSuperAdminRole, TabKey } from './src/auth/roleTabs';
import { BottomTabBar } from './src/components/BottomTabBar';
import { BrandedSplashLoader } from './src/components/BrandedSplashLoader';
import { AttendanceScreen } from './src/screens/academics/AttendanceScreen';
import { MarksScreen } from './src/screens/academics/MarksScreen';
import { FeesScreen } from './src/screens/finance/FeesScreen';
import { ReceiptsScreen } from './src/screens/finance/ReceiptsScreen';
import { AiChatScreen } from './src/screens/head/AiChatScreen';
import { ApprovalsScreen } from './src/screens/head/ApprovalsScreen';
import { FilesScreen } from './src/screens/head/FilesScreen';
import { HeadHomeScreen } from './src/screens/head/HeadHomeScreen';
import { ManageSchoolScreen, ManageSchoolSection } from './src/screens/head/ManageSchoolScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { FeeStatementScreen } from './src/screens/portal/FeeStatementScreen';
import { ReportsScreen } from './src/screens/portal/ReportsScreen';
import { EnrolOcrScreen } from './src/screens/reception/EnrolOcrScreen';
import { SeniorMasterHomeScreen } from './src/screens/senior-master/HomeScreen';
import { ManageClassesScreen } from './src/screens/senior-master/ManageClassesScreen';
import { MyClassScreen } from './src/screens/senior-master/MyClassScreen';
import { ProgressScreen } from './src/screens/senior-master/ProgressScreen';
import { TimetableScreen } from './src/screens/senior-master/TimetableScreen';
import { TeacherHomeScreen } from './src/screens/teacher/HomeScreen';
import { TeacherMarksMode, TeacherMarksScreen } from './src/screens/teacher/MarksScreen';
import { TeacherTimetableScreen } from './src/screens/teacher/TimetableScreen';
import { StudentFeesScreen } from './src/screens/student/FeesScreen';
import { StudentHomeScreen } from './src/screens/student/HomeScreen';
import { ParentDashboardScreen } from './src/screens/parent/ParentDashboardScreen';
import { AccountantHomeScreen } from './src/screens/accountant/HomeScreen';
import { AccountantPaymentsScreen } from './src/screens/accountant/PaymentsScreen';
import {
  AdminHomeScreen,
  AdminRequestQuickFilter,
} from './src/screens/admin/AdminHomeScreen';
import { AdminRequestsScreen } from './src/screens/admin/AdminRequestsScreen';
import { AdminUsersScreen } from './src/screens/admin/AdminUsersScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { SPACING } from './src/theme/tokens';
import {
  configureForegroundNotifications,
  registerDevicePushToken,
} from './src/utils/pushNotifications';

configureForegroundNotifications();

const ANDROID_STATUS_BAR_PADDING =
  Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) + SPACING.md : 0;

function AppShell() {
  const { colors, isDark } = useTheme();
  const { user, isRestoring } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('HOME');
  const [aiReportMode, setAiReportMode] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [timetableInitialTab, setTimetableInitialTab] = useState<'CLASSES' | 'TARGETS'>('CLASSES');
  const [teacherMarksMode, setTeacherMarksMode] = useState<TeacherMarksMode>('MARKS');
  const [teacherMarksClassId, setTeacherMarksClassId] = useState<number | undefined>(undefined);
  const [teacherMarksSubjectId, setTeacherMarksSubjectId] = useState<number | undefined>(undefined);
  const [accountantPayStatus, setAccountantPayStatus] = useState<'PAID' | 'OWING'>('PAID');
  const [accountantAutoRecord, setAccountantAutoRecord] = useState(false);
  const [adminRequestFilter, setAdminRequestFilter] = useState<AdminRequestQuickFilter>('ALL');
  const [adminRequestSchoolId, setAdminRequestSchoolId] = useState<number | null>(null);
  const [adminAutoCreateTicket, setAdminAutoCreateTicket] = useState(false);
  const [adminSelectedSchoolId, setAdminSelectedSchoolId] = useState<number | null>(null);
  const [manageSchoolSection, setManageSchoolSection] = useState<ManageSchoolSection>('TERMS');
  const [seniorMasterSection, setSeniorMasterSection] = useState<'CLASSES' | 'PROGRESS'>('CLASSES');

  const tabs = useMemo(
    () => (user ? getTabsForRole(user.primaryRole) : null),
    [user]
  );

  // Enforce RBAC route guard: if user or role changes, reset to HOME whenever activeTab is not permitted
  useEffect(() => {
    if (!tabs) {
      setActiveTab('HOME');
      return;
    }
    const allowed = tabs.some((t) => t.key === activeTab);
    if (!allowed) {
      setActiveTab('HOME');
    }
  }, [tabs, activeTab]);

  // Register Expo push token after authentication
  useEffect(() => {
    if (!user) return;
    void registerDevicePushToken();
  }, [user]);

  const safeAreaStyle = [
    styles.safeArea,
    { backgroundColor: colors.background, paddingTop: ANDROID_STATUS_BAR_PADDING },
  ];

  if (isRestoring) {
    return (
      <SafeAreaView style={safeAreaStyle}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BrandedSplashLoader />
      </SafeAreaView>
    );
  }

  if (!user || !tabs) {
    return (
      <SafeAreaView style={safeAreaStyle}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <LoginScreen />
      </SafeAreaView>
    );
  }

  const handleOpenAiPromptFromHead = (prompt: string) => {
    setAiInitialPrompt(prompt);
    setAiReportMode(true);
    setActiveTab('AI');
  };

  const handleSelectTab = (tab: TabKey) => {
    if (tab !== 'AI') {
      setAiReportMode(false);
      setAiInitialPrompt(null);
    }
    setActiveTab(tab);
  };

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'HOME':
        if (isSuperAdminRole(user.primaryRole)) {
          return (
            <AdminHomeScreen
              onOpenRequests={(filter = 'ALL', schoolId = null) => {
                setAdminRequestFilter(filter);
                setAdminRequestSchoolId(schoolId);
                setActiveTab('ADMIN_REQUESTS');
              }}
              onOpenUsers={(schoolId = null) => {
                setAdminSelectedSchoolId(schoolId);
                setActiveTab('ADMIN_USERS');
              }}
            />
          );
        }
        if (isHeadOrDeputyRole(user.primaryRole)) {
          return (
            <HeadHomeScreen
              onOpenLateMarksFollowUp={() => {
                setManageSchoolSection('LATE_MARKS');
                setActiveTab('MANAGE_SCHOOL');
              }}
            />
          );
        }
        if (
          user.primaryRole === 'SENIOR_MASTER' ||
          user.primaryRole === 'SENIOR_TEACHER' ||
          user.primaryRole === 'SENIOR_WOMAN'
        ) {
          return (
            <SeniorMasterHomeScreen
              onOpenManageClasses={() => {
                setSeniorMasterSection('CLASSES');
                setActiveTab('MANAGE_CLASSES');
              }}
              onOpenProgress={() => {
                setSeniorMasterSection('PROGRESS');
                setActiveTab('MANAGE_CLASSES');
              }}
            />
          );
        }
        if (user.primaryRole === 'TEACHER' || user.primaryRole === 'HOD') {
          return (
            <TeacherHomeScreen
              onOpenLogExercise={(classId, subjectId) => {
                setTeacherMarksMode('EXERCISE');
                setTeacherMarksClassId(classId);
                setTeacherMarksSubjectId(subjectId);
                setActiveTab('MARKS');
              }}
              onOpenRecordMarks={(classId, subjectId) => {
                setTeacherMarksMode('MARKS');
                setTeacherMarksClassId(classId);
                setTeacherMarksSubjectId(subjectId);
                setActiveTab('MARKS');
              }}
              onOpenDeptVerify={() => {
                setTeacherMarksMode('VERIFY');
                setActiveTab('MARKS');
              }}
            />
          );
        }
        if (
          user.primaryRole === 'ACCOUNTANT' ||
          user.primaryRole === 'BURSAR' ||
          user.primaryRole === 'ACCOUNTS_CLERK'
        ) {
          return (
            <AccountantHomeScreen
              onOpenPayments={(initialStatus = 'PAID', openRecordModal = false) => {
                setAccountantPayStatus(initialStatus);
                setAccountantAutoRecord(openRecordModal);
                setActiveTab('PAYMENTS');
              }}
              onSendReminderAi={handleOpenAiPromptFromHead}
            />
          );
        }
        if (user.primaryRole === 'PARENT') {
          return <ParentDashboardScreen onPayFees={() => setActiveTab('PORTAL_FEES')} />;
        }
        if (user.primaryRole === 'STUDENT') {
          return <StudentHomeScreen onPayFees={() => setActiveTab('PORTAL_FEES')} />;
        }
        return <HomeScreen />;
      case 'MANAGE_SCHOOL':
        return <ManageSchoolScreen initialSection={manageSchoolSection} />;
      case 'MANAGE_CLASSES':
        return <ManageClassesScreen initialSection={seniorMasterSection} />;
      case 'MY_CLASS':
        return <MyClassScreen />;
      case 'TIMETABLE':
        if (user.primaryRole === 'TEACHER' || user.primaryRole === 'HOD') {
          return <TeacherTimetableScreen />;
        }
        return <TimetableScreen initialTab={timetableInitialTab} />;
      case 'PROGRESS':
        return <ProgressScreen />;
      case 'ADMIN_REQUESTS':
        return (
          <AdminRequestsScreen
            initialTypeFilter={adminRequestFilter}
            initialSchoolId={adminRequestSchoolId}
            autoOpenCreate={adminAutoCreateTicket}
            onAutoOpenConsumed={() => setAdminAutoCreateTicket(false)}
          />
        );
      case 'ADMIN_USERS':
        return (
          <AdminUsersScreen
            initialSchoolId={adminSelectedSchoolId}
            onCreateTicketForSchool={(schoolId) => {
              setAdminRequestFilter('ALL');
              setAdminRequestSchoolId(schoolId);
              setAdminAutoCreateTicket(true);
              setActiveTab('ADMIN_REQUESTS');
            }}
          />
        );
      case 'SETTINGS':
        return <SettingsScreen />;
      case 'FILES':
        return <FilesScreen />;
      case 'APPROVALS':
        return <ApprovalsScreen mode="APPROVALS" />;
      case 'REVIEW':
        return <ApprovalsScreen mode="REVIEW" />;
      case 'AI':
      case 'ASSIST':
        return (
          <AiChatScreen
            reportMode={aiReportMode}
            initialPrompt={aiInitialPrompt}
            onExitReportMode={() => {
              setAiReportMode(false);
              setAiInitialPrompt(null);
            }}
          />
        );
      case 'PAYMENTS':
        return (
          <AccountantPaymentsScreen
            initialStatus={accountantPayStatus}
            autoOpenRecord={accountantAutoRecord}
            onAutoOpenConsumed={() => setAccountantAutoRecord(false)}
          />
        );
      case 'FEES':
        return <FeesScreen />;
      case 'RECEIPTS':
        return <ReceiptsScreen />;
      case 'ATTENDANCE':
        return <AttendanceScreen mode="ATTENDANCE" />;
      case 'REGISTER':
        return <AttendanceScreen mode="REGISTER" />;
      case 'MARKS':
        if (user.primaryRole === 'TEACHER' || user.primaryRole === 'HOD') {
          return (
            <TeacherMarksScreen
              initialMode={teacherMarksMode}
              initialClassId={teacherMarksClassId}
              initialSubjectId={teacherMarksSubjectId}
            />
          );
        }
        return <MarksScreen />;
      case 'ENROL':
        return <EnrolOcrScreen />;
      case 'REPORTS':
        return <ReportsScreen />;
      case 'PORTAL_FEES':
        return <StudentFeesScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <SafeAreaView style={safeAreaStyle}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.screenContainer}>{renderActiveScreen()}</View>
      <BottomTabBar tabs={tabs} activeTab={activeTab} onSelectTab={handleSelectTab} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  restoringContainer: {
    flex: 1,
    padding: SPACING.lg,
    justifyContent: 'center',
  },
  screenContainer: {
    flex: 1,
  },
});
