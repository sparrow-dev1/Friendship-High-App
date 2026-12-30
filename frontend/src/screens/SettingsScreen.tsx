import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { adminApi, authApi, headApi, supportApi } from '../api/endpoints';
import {
  AssignableLeadershipRole,
  HeadSchoolProfileResponse,
  PlatformStatusResponse,
  StaffMemberResponse,
  SupportRequestItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import {
  formatRoleLabel,
  isHeadOrDeputyRole,
  isHeadRole,
  isSuperAdminRole,
} from '../auth/roleTabs';
import { SkeletonCard } from '../components/SkeletonCard';
import { useTheme } from '../theme/ThemeContext';
import {
  DEFAULT_PRIMARY_COLOR,
  isValidHexColor,
  normalizeHexColor,
  RADII,
  SCHOOL_THEME_PRESETS,
  SPACING,
  TYPOGRAPHY,
} from '../theme/tokens';
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  FALLBACK_PLATFORM_DEFAULTS,
  getAppVersionMetadata,
  loadPlatformDefaults,
  savePlatformDefaults,
} from '../utils/platformDefaults';

const HEAD_LEADERSHIP_ROLES: { value: AssignableLeadershipRole; label: string }[] = [
  { value: 'DEPUTY_HEAD', label: 'Deputy Head' },
  { value: 'SENIOR_MASTER', label: 'Senior Teacher' },
  { value: 'BURSAR', label: 'Bursar' },
  { value: 'ACCOUNTS_CLERK', label: 'Accounts Clerk' },
];

const DEPUTY_LEADERSHIP_ROLES: { value: AssignableLeadershipRole; label: string }[] = [
  { value: 'SENIOR_MASTER', label: 'Senior Teacher' },
  { value: 'BURSAR', label: 'Bursar' },
  { value: 'ACCOUNTS_CLERK', label: 'Accounts Clerk' },
];

const MIN_PASSWORD_LENGTH = 8;

export function SettingsScreen() {
  const { colors, isDark, toggleMode } = useTheme();
  const { user, logout } = useAuth();
  const isHead = isHeadRole(user?.primaryRole);
  const isHeadOrDeputy = isHeadOrDeputyRole(user?.primaryRole);
  const isAdmin = isSuperAdminRole(user?.primaryRole);

  const appMeta = useMemo(() => getAppVersionMetadata(), []);

  // Super Admin Platform Controls & Health state
  const [platformStatus, setPlatformStatus] = useState<PlatformStatusResponse | null>(null);
  const [loadingPlatform, setLoadingPlatform] = useState(false);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [lastHealthCheckedAt, setLastHealthCheckedAt] = useState<string | null>(null);
  const [healthLatencyMs, setHealthLatencyMs] = useState<number | null>(null);

  // Maintenance Notice state
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceBanner, setMaintenanceBanner] = useState('');
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [platformNotice, setPlatformNotice] = useState<string | null>(null);

  // Platform Defaults state (Default Geofence Radius & Default Theme Color)
  const [defaultRadiusInput, setDefaultRadiusInput] = useState(
    String(DEFAULT_GEOFENCE_RADIUS_METERS)
  );
  const [defaultColorInput, setDefaultColorInput] = useState(DEFAULT_PRIMARY_COLOR);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsFeedback, setDefaultsFeedback] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // Head & Deputy School Profile & Active Term state
  const [schoolProfile, setSchoolProfile] = useState<HeadSchoolProfileResponse | null>(null);
  const [editInitialsModal, setEditInitialsModal] = useState(false);
  const [initialsInput, setInitialsInput] = useState('');
  const [savingSchoolProfile, setSavingSchoolProfile] = useState(false);
  const [schoolProfileNotice, setSchoolProfileNotice] = useState<string | null>(null);

  // Change Password state (collapsible + 8-char + confirm, available to all users)
  const [passwordExpanded, setPasswordExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const formatCheckedTime = (date: Date) =>
    date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const fetchPlatformHealth = useCallback(async (isManualRefresh: boolean) => {
    if (isManualRefresh) {
      setRefreshingHealth(true);
    } else {
      setLoadingPlatform(true);
    }
    setHealthError(null);
    const startedAt = Date.now();
    try {
      const res = await adminApi.getPlatformStatus();
      const elapsed = Date.now() - startedAt;
      setPlatformStatus(res);
      setHealthLatencyMs(elapsed);
      setLastHealthCheckedAt(formatCheckedTime(new Date()));
      setMaintenanceMode(res.maintenanceMode);
      setMaintenanceBanner(res.maintenanceBanner ?? '');

      if (
        typeof res.defaultGeofenceRadiusMeters === 'number' &&
        res.defaultGeofenceRadiusMeters >= 10
      ) {
        const syncedColor =
          res.defaultPrimaryColor && isValidHexColor(res.defaultPrimaryColor)
            ? normalizeHexColor(res.defaultPrimaryColor)
            : DEFAULT_PRIMARY_COLOR;
        setDefaultRadiusInput(String(res.defaultGeofenceRadiusMeters));
        setDefaultColorInput(syncedColor);
        await savePlatformDefaults({
          defaultGeofenceRadiusMeters: res.defaultGeofenceRadiusMeters,
          defaultPrimaryColor: syncedColor,
        });
      }
    } catch (err) {
      setHealthLatencyMs(null);
      setLastHealthCheckedAt(formatCheckedTime(new Date()));
      setHealthError(
        err instanceof Error ? err.message : 'Unable to reach backend health endpoint.'
      );
    } finally {
      setLoadingPlatform(false);
      setRefreshingHealth(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    loadPlatformDefaults().then((stored) => {
      if (!active) return;
      setDefaultRadiusInput(String(stored.defaultGeofenceRadiusMeters));
      setDefaultColorInput(stored.defaultPrimaryColor);
    });
    void fetchPlatformHealth(false);
    return () => {
      active = false;
    };
  }, [isAdmin, fetchPlatformHealth]);

  useEffect(() => {
    if (!isHeadOrDeputy) return;
    let active = true;
    headApi
      .getSchoolProfile()
      .then((res) => {
        if (!active) return;
        setSchoolProfile(res);
        setInitialsInput(res.initials);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isHeadOrDeputy]);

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

  const handleSavePlatformDefaults = async () => {
    const parsedRadius = Number.parseInt(defaultRadiusInput.trim(), 10);
    if (!Number.isFinite(parsedRadius) || parsedRadius < 10 || parsedRadius > 10000) {
      setDefaultsFeedback({
        text: 'Default geofence radius must be between 10 and 10,000 meters.',
        isError: true,
      });
      return;
    }
    const trimmedColor = defaultColorInput.trim();
    if (!isValidHexColor(trimmedColor)) {
      setDefaultsFeedback({
        text: 'Enter a valid 6-digit hex color (e.g. #DC2626).',
        isError: true,
      });
      return;
    }
    const normalizedColor = normalizeHexColor(trimmedColor);

    setSavingDefaults(true);
    setDefaultsFeedback(null);
    try {
      await savePlatformDefaults({
        defaultGeofenceRadiusMeters: parsedRadius,
        defaultPrimaryColor: normalizedColor,
      });
      setDefaultRadiusInput(String(parsedRadius));
      setDefaultColorInput(normalizedColor);

      try {
        const updated = await adminApi.updatePlatformSettings({
          defaultGeofenceRadiusMeters: parsedRadius,
          defaultPrimaryColor: normalizedColor,
        });
        setPlatformStatus(updated);
      } catch {
        // Local persistence still succeeds cleanly
      }

      setDefaultsFeedback({
        text: `Saved onboarding defaults (${parsedRadius}m · ${normalizedColor}).`,
        isError: false,
      });
    } catch (err) {
      setDefaultsFeedback({
        text: err instanceof Error ? err.message : 'Unable to save platform defaults.',
        isError: true,
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleResetPlatformDefaults = async () => {
    setDefaultRadiusInput(String(FALLBACK_PLATFORM_DEFAULTS.defaultGeofenceRadiusMeters));
    setDefaultColorInput(FALLBACK_PLATFORM_DEFAULTS.defaultPrimaryColor);
    setSavingDefaults(true);
    setDefaultsFeedback(null);
    try {
      await savePlatformDefaults(FALLBACK_PLATFORM_DEFAULTS);
      try {
        const updated = await adminApi.updatePlatformSettings({
          defaultGeofenceRadiusMeters: FALLBACK_PLATFORM_DEFAULTS.defaultGeofenceRadiusMeters,
          defaultPrimaryColor: FALLBACK_PLATFORM_DEFAULTS.defaultPrimaryColor,
        });
        setPlatformStatus(updated);
      } catch {
        // Local reset still succeeds cleanly
      }
      setDefaultsFeedback({
        text: `Reset to ${DEFAULT_GEOFENCE_RADIUS_METERS}m and ${DEFAULT_PRIMARY_COLOR}.`,
        isError: false,
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleSaveSchoolInitials = async () => {
    if (!isHead) return;
    const cleaned = initialsInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 2 || cleaned.length > 10) {
      setSchoolProfileNotice('School initials must be 2–10 letters/digits (e.g. FHS).');
      return;
    }
    setSavingSchoolProfile(true);
    setSchoolProfileNotice(null);
    try {
      const updated = await headApi.updateSchoolProfile({ initials: cleaned });
      setSchoolProfile(updated);
      setInitialsInput(updated.initials);
      setEditInitialsModal(false);
      setSchoolProfileNotice(`Updated student ID prefix to ${updated.initials}.`);
    } catch (err) {
      setSchoolProfileNotice(
        err instanceof Error ? err.message : 'Unable to update school initials.'
      );
    } finally {
      setSavingSchoolProfile(false);
    }
  };

  // Inline live password validation errors while typing
  const trimmedNewPassword = newPassword.trim();
  const trimmedConfirmPassword = confirmPassword.trim();
  const inlineNewPwdError =
    trimmedNewPassword.length > 0 && trimmedNewPassword.length < MIN_PASSWORD_LENGTH
      ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters (${trimmedNewPassword.length}/${MIN_PASSWORD_LENGTH}).`
      : null;
  const inlineConfirmPwdError =
    trimmedConfirmPassword.length > 0 && trimmedConfirmPassword !== trimmedNewPassword
      ? 'Confirm password does not match new password.'
      : null;

  const handleChangeOwnPassword = async () => {
    if (!currentPassword) {
      setPwdFeedback({
        text: 'Enter your current password.',
        isError: true,
      });
      return;
    }
    if (trimmedNewPassword.length < MIN_PASSWORD_LENGTH) {
      setPwdFeedback({
        text: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
        isError: true,
      });
      return;
    }
    if (trimmedNewPassword !== trimmedConfirmPassword) {
      setPwdFeedback({
        text: 'Confirm password does not match new password.',
        isError: true,
      });
      return;
    }
    if (trimmedNewPassword === currentPassword) {
      setPwdFeedback({
        text: 'New password must be different from your current password.',
        isError: true,
      });
      return;
    }

    setChangingPwd(true);
    setPwdFeedback(null);
    try {
      const payload = { currentPassword, newPassword: trimmedNewPassword };
      const msg = isAdmin
        ? await adminApi.changeOwnPassword(payload)
        : await authApi.changePassword(payload);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordExpanded(false);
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
      setStaffList(
        list.filter((s) => {
          if (s.username === user?.username) return false;
          if (!isHead && (s.roles.includes('DEPUTY_HEAD') || s.roles.includes('DEPUTY'))) {
            return false;
          }
          return true;
        })
      );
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

  const defaultColorPreview = isValidHexColor(defaultColorInput)
    ? normalizeHexColor(defaultColorInput)
    : DEFAULT_PRIMARY_COLOR;

  const isApiHealthy = !healthError && (platformStatus?.apiStatus ?? 'UP') === 'UP';
  const roleOptions = isHead ? HEAD_LEADERSHIP_ROLES : DEPUTY_LEADERSHIP_ROLES;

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

      {/* School Profile & Active Term (Head & Deputy) */}
      {isHeadOrDeputy ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}>
              SCHOOL PROFILE &amp; ACTIVE TERM
            </Text>
            {isHead && schoolProfile ? (
              <Pressable
                onPress={() => setEditInitialsModal(true)}
                style={[
                  styles.inlineActionBtn,
                  { borderColor: colors.border, backgroundColor: colors.background },
                ]}
              >
                <Ionicons name="create-outline" size={14} color={colors.textPrimary} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                  Edit Initials
                </Text>
              </Pressable>
            ) : null}
          </View>

          {schoolProfile ? (
            <View style={{ gap: 4 }}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {schoolProfile.schoolName} ({schoolProfile.initials})
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Student ID Prefix: {schoolProfile.initials} · Active Term:{' '}
                {schoolProfile.activeTermName}
              </Text>
              {schoolProfile.activeTermStartDate && schoolProfile.activeTermEndDate ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Term Dates: {schoolProfile.activeTermStartDate} →{' '}
                  {schoolProfile.activeTermEndDate}
                  {schoolProfile.activeTermLocked ? ' (Locked)' : ''}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {user?.schoolName ?? 'School'} · Loading active term details...
            </Text>
          )}
          {schoolProfileNotice ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
              {schoolProfileNotice}
            </Text>
          ) : null}
        </View>
      ) : null}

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
            <View style={styles.rowBetween}>
              <Text
                style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
              >
                PLATFORM &amp; INTEGRATIONS HEALTH
              </Text>
              <Pressable
                disabled={refreshingHealth || loadingPlatform}
                onPress={() => void fetchPlatformHealth(true)}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    opacity: refreshingHealth || loadingPlatform ? 0.6 : pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name="refresh-outline" size={14} color={colors.textPrimary} />
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.textPrimary, fontWeight: '600' },
                  ]}
                >
                  {refreshingHealth ? 'Refreshing...' : 'Refresh Health'}
                </Text>
              </Pressable>
            </View>

            {loadingPlatform && !platformStatus ? (
              <SkeletonCard height={80} />
            ) : (
              <View style={{ gap: 8 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons
                      name={isApiHealthy ? 'checkmark-circle' : 'alert-circle'}
                      size={16}
                      color={isApiHealthy ? '#16A34A' : colors.error}
                    />
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                      Spring Boot API &amp; PostgreSQL
                    </Text>
                  </View>
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: isApiHealthy ? '#16A34A' : colors.error, fontWeight: '700' },
                    ]}
                  >
                    {healthError ? 'UNREACHABLE' : (platformStatus?.apiStatus ?? 'UP')}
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

                {healthError ? (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                    {healthError}
                  </Text>
                ) : null}

                <View style={styles.rowBetween}>
                  {platformStatus ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Active Tenants: {platformStatus.activeSchools} / {platformStatus.totalSchools}{' '}
                      schools
                    </Text>
                  ) : (
                    <View />
                  )}
                  {lastHealthCheckedAt ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Checked {lastHealthCheckedAt}
                      {healthLatencyMs !== null ? ` (${healthLatencyMs}ms)` : ''}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}
          </View>

          {/* Platform Defaults */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text
              style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
            >
              ONBOARDING PRESETS
            </Text>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Platform Defaults
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Pre-filled values when registering new tenant schools.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                Default Geofence Radius (meters)
              </Text>
              <TextInput
                value={defaultRadiusInput}
                onChangeText={(text) => {
                  setDefaultRadiusInput(text.replace(/[^0-9]/g, ''));
                  setDefaultsFeedback(null);
                }}
                placeholder={String(DEFAULT_GEOFENCE_RADIUS_METERS)}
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
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                Default Platform Theme Color
              </Text>
              <View style={styles.swatchRow}>
                {SCHOOL_THEME_PRESETS.map((preset) => {
                  const selected =
                    normalizeHexColor(defaultColorInput) === normalizeHexColor(preset.hex);
                  return (
                    <Pressable
                      key={preset.hex}
                      onPress={() => {
                        setDefaultColorInput(preset.hex);
                        setDefaultsFeedback(null);
                      }}
                      style={[
                        styles.swatchChip,
                        {
                          borderColor: selected ? colors.textPrimary : colors.border,
                          backgroundColor: colors.background,
                          borderWidth: selected ? 2 : 1,
                        },
                      ]}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: preset.hex }]} />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          {
                            color: colors.textPrimary,
                            fontWeight: selected ? '700' : '500',
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.hexInputRow}>
                <View
                  style={[
                    styles.colorPreviewBox,
                    { backgroundColor: defaultColorPreview, borderColor: colors.border },
                  ]}
                />
                <TextInput
                  value={defaultColorInput}
                  onChangeText={(text) => {
                    setDefaultColorInput(text);
                    setDefaultsFeedback(null);
                  }}
                  placeholder={DEFAULT_PRIMARY_COLOR}
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={7}
                  style={[
                    styles.input,
                    styles.hexInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.buttonRow}>
              <Pressable
                disabled={savingDefaults}
                onPress={() => void handleSavePlatformDefaults()}
                style={[
                  styles.primaryButton,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: savingDefaults ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {savingDefaults ? 'Saving...' : 'Save Defaults'}
                </Text>
              </Pressable>
              <Pressable
                disabled={savingDefaults}
                onPress={() => void handleResetPlatformDefaults()}
                style={[
                  styles.secondaryButton,
                  { borderColor: colors.border, opacity: savingDefaults ? 0.65 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                  Reset (150m · #DC2626)
                </Text>
              </Pressable>
            </View>

            {defaultsFeedback ? (
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  { color: defaultsFeedback.isError ? colors.error : colors.successText },
                ]}
              >
                {defaultsFeedback.text}
              </Text>
            ) : null}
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
        </>
      ) : null}

      {/* Change Password (All Authenticated Users — Collapsible + 8-char + Confirm) */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Pressable
          onPress={() => {
            setPasswordExpanded((prev) => !prev);
            setPwdFeedback(null);
          }}
          style={styles.rowBetween}
        >
          <View style={styles.flex}>
            <Text
              style={[TYPOGRAPHY.caption, styles.sectionLabel, { color: colors.textSecondary }]}
            >
              SECURITY
            </Text>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Change Password
            </Text>
          </View>
          <View
            style={[
              styles.inlineActionBtn,
              { borderColor: colors.border, backgroundColor: colors.background },
            ]}
          >
            <Ionicons
              name={passwordExpanded ? 'chevron-up-outline' : 'lock-closed-outline'}
              size={14}
              color={colors.textPrimary}
            />
            <Text
              style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}
            >
              {passwordExpanded ? 'Hide' : 'Update'}
            </Text>
          </View>
        </Pressable>

        {passwordExpanded ? (
          <View style={{ gap: SPACING.sm, marginTop: 4 }}>
            <TextInput
              value={currentPassword}
              onChangeText={(text) => {
                setCurrentPassword(text);
                setPwdFeedback(null);
              }}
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

            <View style={{ gap: 4 }}>
              <TextInput
                value={newPassword}
                onChangeText={(text) => {
                  setNewPassword(text);
                  setPwdFeedback(null);
                }}
                placeholder={`New password (min ${MIN_PASSWORD_LENGTH} characters)`}
                placeholderTextColor={colors.textSecondary}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: inlineNewPwdError ? colors.error : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {inlineNewPwdError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                  {inlineNewPwdError}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: 4 }}>
              <TextInput
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  setPwdFeedback(null);
                }}
                placeholder="Confirm new password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: inlineConfirmPwdError ? colors.error : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {inlineConfirmPwdError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                  {inlineConfirmPwdError}
                </Text>
              ) : null}
            </View>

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
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  { color: colors.primaryButtonText, fontWeight: '700' },
                ]}
              >
                {changingPwd ? 'Updating...' : 'Update Password'}
              </Text>
            </Pressable>
          </View>
        ) : null}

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

      {/* Assign Leadership Roles (HEAD & DEPUTY; DEPUTY role assignment restricted to HEAD) */}
      {isHeadOrDeputy ? (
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
                {isHead
                  ? 'Assign Deputy Head, Senior Teacher, Bursar, or Accounts Clerk'
                  : 'Assign Senior Teacher, Bursar, or Accounts Clerk'}
              </Text>
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Manage →</Text>
          </Pressable>
          {roleNotice ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{roleNotice}</Text>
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

      {/* Subtle App Version Footer */}
      <View style={styles.versionFooter}>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          App Version {appMeta.version} · {appMeta.buildProfile}
        </Text>
      </View>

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

      {/* Edit School Initials Modal (HEAD only) */}
      <Modal
        visible={editInitialsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setEditInitialsModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setEditInitialsModal(false)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Edit School Initials
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Used as the prefix for auto-generated Student IDs (e.g. FHS).
            </Text>
            <TextInput
              value={initialsInput}
              onChangeText={(text) =>
                setInitialsInput(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
              }
              placeholder="FHS"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="characters"
              maxLength={10}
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
                onPress={() => setEditInitialsModal(false)}
                style={[styles.secondaryButton, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingSchoolProfile}
                onPress={() => void handleSaveSchoolInitials()}
                style={[styles.primaryButton, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingSchoolProfile ? 'Saving...' : 'Save Initials'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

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
                      {roleOptions.map((item) => (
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
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  sectionLabel: {
    letterSpacing: 0.7,
  },
  fieldGroup: {
    gap: 6,
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  inlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 6,
    borderRadius: RADII.sm,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  hexInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  colorPreviewBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  hexInput: {
    flex: 1,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  versionFooter: {
    alignItems: 'center',
    paddingTop: SPACING.xs,
  },
  signOutButton: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: 2,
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
