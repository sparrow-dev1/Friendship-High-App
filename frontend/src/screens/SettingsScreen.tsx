import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminApi, headApi, supportApi } from '../api/endpoints';
import {
  AssignableLeadershipRole,
  PlatformStatusResponse,
  StaffMemberResponse,
  SupportRequestItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatRoleLabel, isSuperAdminRole } from '../auth/roleTabs';
import { SkeletonCard } from '../components/SkeletonCard';
import { DEFAULT_API_BASE_URL, getApiBaseUrl, saveApiBaseUrl } from '../config';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

const LEADERSHIP_ROLES: { value: AssignableLeadershipRole; label: string }[] = [
  { value: 'DEPUTY_HEAD', label: 'Deputy Head' },
  { value: 'SENIOR_MASTER', label: 'Senior Master' },
  { value: 'BURSAR', label: 'Bursar' },
  { value: 'ACCOUNTS_CLERK', label: 'Accounts Clerk' },
];

export function SettingsScreen() {
  const { colors, isDark, toggleMode } = useTheme();
  const { user, logout } = useAuth();
  const isHead = user?.primaryRole === 'HEAD';
  const isAdmin = isSuperAdminRole(user?.primaryRole);

  // Super Admin Platform Controls state
  const [platformStatus, setPlatformStatus] = useState<PlatformStatusResponse | null>(null);
  const [loadingPlatform, setLoadingPlatform] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceBanner, setMaintenanceBanner] = useState('');
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [platformNotice, setPlatformNotice] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setLoadingPlatform(true);
    adminApi
      .getPlatformStatus()
      .then((res) => {
        if (!active) return;
        setPlatformStatus(res);
        setMaintenanceMode(res.maintenanceMode);
        setMaintenanceBanner(res.maintenanceBanner ?? '');
      })
      .catch(() => {
        // Non-blocking on initial render
      })
      .finally(() => {
        if (active) setLoadingPlatform(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleToggleMaintenance = async (next: boolean) => {
    setMaintenanceMode(next);
    setSavingPlatform(true);
    setPlatformNotice(null);
    try {
      const updated = await adminApi.updatePlatformSettings({
        maintenanceMode: next,
        maintenanceBanner: maintenanceBanner.trim() || undefined,
      });
      setPlatformStatus(updated);
      setPlatformNotice(
        next ? 'Maintenance banner enabled across platform.' : 'Maintenance banner turned off.'
      );
    } catch (err) {
      setMaintenanceMode(!next);
      setPlatformNotice(err instanceof Error ? err.message : 'Unable to update maintenance status.');
    } finally {
      setSavingPlatform(false);
    }
  };

  const handleSaveMaintenanceBanner = async () => {
    setSavingPlatform(true);
    setPlatformNotice(null);
    try {
      const updated = await adminApi.updatePlatformSettings({
        maintenanceMode,
        maintenanceBanner: maintenanceBanner.trim(),
      });
      setPlatformStatus(updated);
      setPlatformNotice('Maintenance banner message saved.');
    } catch (err) {
      setPlatformNotice(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setSavingPlatform(false);
    }
  };

  const handleChangeOwnPassword = async () => {
    if (!currentPassword || newAdminPassword.trim().length < 6) {
      setPwdFeedback({
        text: 'Enter your current password and a new password (min 6 characters).',
        isError: true,
      });
      return;
    }
    setChangingPwd(true);
    setPwdFeedback(null);
    try {
      const msg = await adminApi.changeOwnPassword({
        currentPassword,
        newPassword: newAdminPassword.trim(),
      });
      setCurrentPassword('');
      setNewAdminPassword('');
      setPwdFeedback({ text: msg, isError: false });
    } catch (err) {
      setPwdFeedback({
        text: err instanceof Error ? err.message : 'Unable to change password.',
        isError: true,
      });
    } finally {
      setChangingPwd(false);
    }
  };

  const [issueModalVisible, setIssueModalVisible] = useState(false);
  const [issueCategory, setIssueCategory] = useState('LOGIN_ISSUE');
  const [issueSubject, setIssueSubject] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [issueNotice, setIssueNotice] = useState<string | null>(null);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [myIssues, setMyIssues] = useState<SupportRequestItem[]>([]);

  const openIssueModal = async () => {
    setIssueModalVisible(true);
    setIssueError(null);
    try {
      const list = await supportApi.listMyIssues();
      setMyIssues(list);
    } catch {
      // Non-blocking
    }
  };

  const handleSubmitIssue = async () => {
    if (!issueSubject.trim()) {
      setIssueError('Enter a short summary of the issue.');
      return;
    }
    setSubmittingIssue(true);
    setIssueError(null);
    try {
      const created = await supportApi.submitIssue({
        category: issueCategory,
        subject: issueSubject.trim(),
        description: issueDesc.trim() || undefined,
      });
      setMyIssues((prev) => [created, ...prev]);
      setIssueSubject('');
      setIssueDesc('');
      setIssueNotice('Issue sent to System Administrator.');
      setIssueModalVisible(false);
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Unable to submit issue.');
    } finally {
      setSubmittingIssue(false);
    }
  };

  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [staffList, setStaffList] = useState<StaffMemberResponse[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMemberResponse | null>(null);
  const [assigningRole, setAssigningRole] = useState(false);
  const [roleNotice, setRoleNotice] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const openRoleModal = async () => {
    setRoleModalVisible(true);
    setSelectedStaff(null);
    setRoleError(null);
    setLoadingStaff(true);
    try {
      const list = await headApi.listStaff();
      setStaffList(list.filter((s) => s.username !== user?.username));
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Unable to load staff list.');
    } finally {
      setLoadingStaff(false);
    }
  };

  const handleAssignRole = async (role: AssignableLeadershipRole) => {
    if (!selectedStaff) return;
    setAssigningRole(true);
    setRoleError(null);
    try {
      const updated = await headApi.assignStaffRole(selectedStaff.id, role);
      setStaffList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedStaff(updated);
      setRoleNotice(`Assigned ${formatRoleLabel(role)} to ${updated.fullName}.`);
      setRoleModalVisible(false);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Unable to update staff role.');
    } finally {
      setAssigningRole(false);
    }
  };

  const handleSaveApiUrl = async () => {
    const normalized = await saveApiBaseUrl(apiUrl);
    setApiUrl(normalized);
    setSavedNotice(`Saved: ${normalized}`);
  };

  const handleResetApiUrl = async () => {
    const normalized = await saveApiBaseUrl(DEFAULT_API_BASE_URL);
    setApiUrl(normalized);
    setSavedNotice(`Reset to ${normalized}`);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Settings</Text>

      {/* Account Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}>
          ACCOUNT
        </Text>
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
          {user?.fullName ?? 'Unknown User'}
        </Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          @{user?.username} · {user ? formatRoleLabel(user.primaryRole) : ''}
          {isAdmin
            ? ' · All Schools (System Owner)'
            : user?.schoolName
              ? ` · ${user.schoolName}`
              : ''}
        </Text>
      </View>

      {/* SUPER ADMIN PLATFORM CONTROLS */}
      {isAdmin ? (
        <>
          {/* System & Paynow Health Indicator */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text
              style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
            >
              PLATFORM &amp; INTEGRATIONS HEALTH
            </Text>
            {loadingPlatform && !platformStatus ? (
              <SkeletonCard height={80} />
            ) : (
              <View style={{ gap: 8 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                      Spring Boot API &amp; PostgreSQL
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: '#16A34A', fontWeight: '700' }]}>
                    {platformStatus?.apiStatus ?? 'UP'}
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons
                      name={platformStatus?.paynowConfigured ? 'card' : 'card-outline'}
                      size={16}
                      color={platformStatus?.paynowConfigured ? '#16A34A' : '#D97706'}
                    />
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                      Paynow Payment Gateway
                    </Text>
                  </View>
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color: platformStatus?.paynowConfigured ? '#16A34A' : '#D97706',
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {platformStatus?.paynowConfigured ? 'LIVE CONFIGURED' : 'SANDBOX / UNSET'}
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons
                      name="sparkles-outline"
                      size={16}
                      color={platformStatus?.geminiConfigured ? '#16A34A' : '#D97706'}
                    />
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                      Gemini AI Assistant &amp; OCR
                    </Text>
                  </View>
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color: platformStatus?.geminiConfigured ? '#16A34A' : '#D97706',
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {platformStatus?.geminiConfigured ? 'CONFIGURED' : 'FALLBACK MODE'}
                  </Text>
                </View>

                {platformStatus ? (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Active Tenants: {platformStatus.activeSchools} / {platformStatus.totalSchools}{' '}
                    schools
                  </Text>
                ) : null}
              </View>
            )}
          </View>

          {/* Platform Maintenance Banner Toggle */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text
                  style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
                >
                  PLATFORM STATUS BANNER
                </Text>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Maintenance Notice
                </Text>
              </View>
              <Switch
                disabled={savingPlatform}
                value={maintenanceMode}
                onValueChange={(val) => void handleToggleMaintenance(val)}
                trackColor={{ false: colors.border, true: colors.primaryColor }}
                thumbColor="#FFFFFF"
              />
            </View>
            <TextInput
              value={maintenanceBanner}
              onChangeText={setMaintenanceBanner}
              placeholder="Maintenance banner text shown to admins..."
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
              disabled={savingPlatform}
              onPress={() => void handleSaveMaintenanceBanner()}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: colors.primaryButtonBg,
                  alignSelf: 'flex-start',
                  opacity: savingPlatform ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                {savingPlatform ? 'Saving...' : 'Save Banner Message'}
              </Text>
            </Pressable>
            {platformNotice ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                {platformNotice}
              </Text>
            ) : null}
          </View>

          {/* Super Admin Password Management */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text
              style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
            >
              SUPER ADMIN SECURITY
            </Text>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Change Password
            </Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Current password"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              autoCapitalize="none"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={newAdminPassword}
              onChangeText={setNewAdminPassword}
              placeholder="New password (min 6 characters)"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              autoCapitalize="none"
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
              disabled={changingPwd}
              onPress={() => void handleChangeOwnPassword()}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: colors.primaryButtonBg,
                  alignSelf: 'flex-start',
                  opacity: changingPwd ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                {changingPwd ? 'Updating...' : 'Update Password'}
              </Text>
            </Pressable>
            {pwdFeedback ? (
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  { color: pwdFeedback.isError ? colors.error : colors.successText },
                ]}
              >
                {pwdFeedback.text}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}

      {/* Appearance Card */}
      <View
        style={[
          styles.card,
          styles.rowBetween,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.flex}>
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            Dark Mode
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {isDark ? 'On' : 'Off'}
          </Text>
        </View>
        <Switch
          value={isDark}
          onValueChange={toggleMode}
          trackColor={{ false: colors.border, true: colors.activeTab }}
          thumbColor={isDark ? '#0D0D0D' : '#FFFFFF'}
        />
      </View>

      {/* Assign Leadership Roles (HEAD only) */}
      {isHead ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable onPress={() => void openRoleModal()} style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Assign Leadership Roles
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Assign Deputy Head, Senior Master, Bursar, or Accounts Clerk
              </Text>
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Manage →</Text>
          </Pressable>
          {roleNotice ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{roleNotice}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Backend API URL Editor (Development Only) */}
      {__DEV__ ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}>
            BACKEND API URL
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            Use your machine&apos;s LAN IP when testing on a physical device.
          </Text>
          <TextInput
            value={apiUrl}
            onChangeText={(text) => {
              setApiUrl(text);
              setSavedNotice(null);
            }}
            placeholder={DEFAULT_API_BASE_URL}
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => void handleSaveApiUrl()}
              style={[styles.primaryButton, { backgroundColor: colors.primaryButtonBg }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                Save URL
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleResetApiUrl()}
              style={[styles.secondaryButton, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Reset Default</Text>
            </Pressable>
          </View>
          {savedNotice ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{savedNotice}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Report an Issue to System Admin (for all non-Admin staff) */}
      {!isAdmin ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}>
            SYSTEM SUPPORT
          </Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
            Need help with your account, role, timetable, or app issue? Send a ticket directly to the System Administrator.
          </Text>
          <Pressable
            onPress={() => void openIssueModal()}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: colors.primaryButtonBg,
                opacity: pressed ? 0.8 : 1,
                alignSelf: 'flex-start',
              },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
              Report Issue to Admin
            </Text>
          </Pressable>
          {issueNotice ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{issueNotice}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Sign Out */}
      <Pressable
        onPress={() => void logout()}
        style={({ pressed }) => [
          styles.signOutButton,
          {
            borderColor: colors.error,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.error }]}>Sign Out</Text>
      </Pressable>

      {/* Report Issue to Admin Modal */}
      <Modal
        visible={issueModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIssueModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIssueModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Report Issue to Admin
              </Text>
              <Pressable
                onPress={() => setIssueModalVisible(false)}
                style={[styles.secondaryButton, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Close</Text>
              </Pressable>
            </View>

            {issueError ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{issueError}</Text>
            ) : null}

            <View style={styles.roleChipsRow}>
              {[
                { key: 'LOGIN_ISSUE', label: 'Login / Phone' },
                { key: 'ROLE_ACCESS', label: 'Role / Access' },
                { key: 'TIMETABLE', label: 'Timetable' },
                { key: 'BUG', label: 'App Bug' },
                { key: 'GENERAL', label: 'Other' },
              ].map((cat) => {
                const active = issueCategory === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    onPress={() => setIssueCategory(cat.key)}
                    style={[
                      styles.secondaryButton,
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
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={issueSubject}
              onChangeText={setIssueSubject}
              placeholder="Short summary of the issue"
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

            <TextInput
              value={issueDesc}
              onChangeText={setIssueDesc}
              placeholder="Extra details (optional)"
              placeholderTextColor={colors.textSecondary}
              multiline
              numberOfLines={3}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 72,
                  textAlignVertical: 'top',
                },
              ]}
            />

            <Pressable
              disabled={submittingIssue}
              onPress={() => void handleSubmitIssue()}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: colors.primaryButtonBg,
                  opacity: submittingIssue ? 0.6 : 1,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                {submittingIssue ? 'Submitting...' : 'Submit to Admin'}
              </Text>
            </Pressable>

            {myIssues.length > 0 ? (
              <ScrollView style={{ maxHeight: 160 }} contentContainerStyle={{ gap: 6 }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                  YOUR RECENT TICKETS
                </Text>
                {myIssues.slice(0, 5).map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.staffRow,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                      [{item.status}] {item.subject}
                    </Text>
                    {item.resolutionNote ? (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                        Admin: {item.resolutionNote}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Assign Leadership Roles Modal */}
      <Modal
        visible={roleModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRoleModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setRoleModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Assign Leadership Role
              </Text>
              <Pressable
                onPress={() => setRoleModalVisible(false)}
                style={[styles.secondaryButton, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Close</Text>
              </Pressable>
            </View>

            {roleError ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{roleError}</Text>
            ) : null}

            {loadingStaff ? (
              <SkeletonCard height={90} />
            ) : staffList.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No other staff accounts found.
              </Text>
            ) : (
              <>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  1. Pick a staff member
                </Text>
                <ScrollView style={styles.staffList} contentContainerStyle={styles.staffListContent}>
                  {staffList.map((member) => {
                    const active = selectedStaff?.id === member.id;
                    return (
                      <Pressable
                        key={member.id}
                        onPress={() => setSelectedStaff(member)}
                        style={[
                          styles.staffRow,
                          {
                            backgroundColor: active ? colors.pillBg : colors.background,
                            borderColor: active ? colors.activeTab : colors.border,
                          },
                        ]}
                      >
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                          {member.fullName}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          @{member.username} · {member.roles.join(', ') || 'No role'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {selectedStaff ? (
                  <View style={styles.rolePickerSection}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      2. Assign role to {selectedStaff.fullName}
                    </Text>
                    <View style={styles.roleChipsRow}>
                      {LEADERSHIP_ROLES.map((item) => (
                        <Pressable
                          key={item.value}
                          disabled={assigningRole}
                          onPress={() => void handleAssignRole(item.value)}
                          style={[
                            styles.primaryButton,
                            {
                              backgroundColor: colors.primaryButtonBg,
                              opacity: assigningRole ? 0.6 : 1,
                            },
                          ]}
                        >
                          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                            {item.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </View>
      </Modal>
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
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  sectionLabel: {
    letterSpacing: 0.7,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  primaryButton: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
  },
  secondaryButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  signOutButton: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    maxHeight: '80%',
  },
  staffList: {
    maxHeight: 220,
  },
  staffListContent: {
    gap: SPACING.xs,
  },
  staffRow: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 2,
  },
  rolePickerSection: {
    gap: SPACING.sm,
  },
  roleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
});
