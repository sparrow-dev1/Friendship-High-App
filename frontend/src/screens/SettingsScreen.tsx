import React, { useState } from 'react';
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
import { headApi } from '../api/endpoints';
import { AssignableLeadershipRole, StaffMemberResponse } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatRoleLabel } from '../auth/roleTabs';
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
        </Text>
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
