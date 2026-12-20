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
import { getTabsForRole, TabKey } from './src/auth/roleTabs';
import { BottomTabBar } from './src/components/BottomTabBar';
import { HomeWireframeSkeleton } from './src/components/SkeletonCard';
import { AttendanceScreen } from './src/screens/academics/AttendanceScreen';
import { MarksScreen } from './src/screens/academics/MarksScreen';
import { FeesScreen } from './src/screens/finance/FeesScreen';
import { ReceiptsScreen } from './src/screens/finance/ReceiptsScreen';
import { AiChatScreen } from './src/screens/head/AiChatScreen';
import { ApprovalsScreen } from './src/screens/head/ApprovalsScreen';
import { DeputyHomeScreen } from './src/screens/head/DeputyHomeScreen';
import { FilesScreen } from './src/screens/head/FilesScreen';
import { HeadHomeScreen } from './src/screens/head/HeadHomeScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { FeeStatementScreen } from './src/screens/portal/FeeStatementScreen';
import { ReportsScreen } from './src/screens/portal/ReportsScreen';
import { EnrolOcrScreen } from './src/screens/reception/EnrolOcrScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { SPACING } from './src/theme/tokens';

const ANDROID_STATUS_BAR_PADDING =
  Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) + SPACING.md : 0;

function AppShell() {
  const { colors, isDark } = useTheme();
  const { user, isRestoring } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('HOME');
  const [aiReportMode, setAiReportMode] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);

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

  const safeAreaStyle = [
    styles.safeArea,
    { backgroundColor: colors.background, paddingTop: ANDROID_STATUS_BAR_PADDING },
  ];

  if (isRestoring) {
    return (
      <SafeAreaView style={safeAreaStyle}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.restoringContainer}>
          <HomeWireframeSkeleton />
        </View>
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

  const handleCreateReportFromHeadHome = () => {
    setAiInitialPrompt(null);
    setAiReportMode(true);
    setActiveTab('AI');
  };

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
        if (user.primaryRole === 'HEAD') {
          return (
            <HeadHomeScreen
              onCreateReport={handleCreateReportFromHeadHome}
              onOpenAiPrompt={handleOpenAiPromptFromHead}
            />
          );
        }
        if (user.primaryRole === 'DEPUTY_HEAD') {
          return (
            <DeputyHomeScreen
              onOpenFiles={() => setActiveTab('FILES')}
              onOpenAiPrompt={handleOpenAiPromptFromHead}
            />
          );
        }
        return <HomeScreen />;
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
      case 'FEES':
        return <FeesScreen />;
      case 'RECEIPTS':
        return <ReceiptsScreen />;
      case 'ATTENDANCE':
        return <AttendanceScreen mode="ATTENDANCE" />;
      case 'REGISTER':
        return <AttendanceScreen mode="REGISTER" />;
      case 'MARKS':
        return <MarksScreen />;
      case 'ENROL':
        return <EnrolOcrScreen />;
      case 'REPORTS':
        return <ReportsScreen />;
      case 'PORTAL_FEES':
        return <FeeStatementScreen />;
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
