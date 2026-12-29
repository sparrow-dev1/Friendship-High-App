import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminApi } from '../../api/endpoints';
import {
  SchoolStaffMemberItem,
  SchoolStatus,
  SchoolSummaryItem,
} from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { RegisterSchoolModal } from './RegisterSchoolModal';

interface AdminUsersScreenProps {
  initialSchoolId?: number | null;
  onCreateTicketForSchool?: (schoolId: number) => void;
}

type SchoolDetailSubTab = 'OVERVIEW' | 'STAFF' | 'STUDENTS';
type SortMode = 'ALPHA' | 'RECENT';

const ASSIGNABLE_SCHOOL_ROLES = [
  'HEAD',
  'DEPUTY_HEAD',
  'SENIOR_MASTER',
  'SENIOR_WOMAN',
  'HOD',
  'TEACHER',
  'ACCOUNTANT',
  'BURSAR',
  'ACCOUNTS_CLERK',
  'RECEPTIONIST',
] as const;

function statusBadgeStyle(status: string): { bg: string; fg: string; label: string } {
  const upper = (status || 'ACTIVE').toUpperCase();
  if (upper === 'INACTIVE') {
    return { bg: '#FEE2E2', fg: '#DC2626', label: 'Inactive' };
  }
  if (upper === 'TRIAL') {
    return { bg: '#FEF3C7', fg: '#D97706', label: 'Trial' };
  }
  return { bg: '#DCFCE7', fg: '#16A34A', label: 'Active' };
}

function formatSchoolType(type: string): string {
  return type === 'PRIMARY' ? 'Primary School' : 'High School';
}

export function AdminUsersScreen({
  initialSchoolId = null,
  onCreateTicketForSchool,
}: AdminUsersScreenProps) {
  const { colors } = useTheme();
  const [selectedSchoolId, setSelectedSchoolId] = useState<number | null>(initialSchoolId);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('ALPHA');
  const [registerOpen, setRegisterOpen] = useState(false);

  // Level 2 Detail state
  const [subTab, setSubTab] = useState<SchoolDetailSubTab>('OVERVIEW');
  const [detailSearch, setDetailSearch] = useState('');
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [detailNotice, setDetailNotice] = useState<string | null>(null);

  // Staff edit / password reset modal inside Level 2 Leadership & Staff
  const [selectedStaff, setSelectedStaff] = useState<SchoolStaffMemberItem | null>(null);
  const [staffRoleInput, setStaffRoleInput] = useState('TEACHER');
  const [staffPhoneInput, setStaffPhoneInput] = useState('');
  const [staffActiveInput, setStaffActiveInput] = useState(true);
  const [staffNewPassword, setStaffNewPassword] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffModalError, setStaffModalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSchoolId !== null) {
      setSelectedSchoolId(initialSchoolId);
    }
  }, [initialSchoolId]);

  const {
    data: schools,
    loading: schoolsLoading,
    refreshing: schoolsRefreshing,
    error: schoolsError,
    refresh: refreshSchools,
  } = useApi(() => adminApi.listSchools(), [], 'admin-schools-directory');

  const {
    data: schoolDetail,
    loading: detailLoading,
    refreshing: detailRefreshing,
    error: detailError,
    refresh: refreshDetail,
  } = useApi(
    async () => {
      if (selectedSchoolId === null) return null;
      return adminApi.getSchoolDetail(selectedSchoolId);
    },
    [selectedSchoolId]
  );

  const filteredSchools = useMemo(() => {
    const list = [...(schools ?? [])];
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? list.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            (s.registrationNumber ?? '').toLowerCase().includes(q) ||
            (s.location ?? '').toLowerCase().includes(q) ||
            (s.headName ?? '').toLowerCase().includes(q)
        )
      : list;

    if (sortMode === 'RECENT') {
      matched.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
    } else {
      matched.sort((a, b) => a.name.localeCompare(b.name));
    }
    return matched;
  }, [schools, searchQuery, sortMode]);

  const filteredStaff = useMemo(() => {
    const list = schoolDetail?.staff ?? [];
    const q = detailSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (st) =>
        st.fullName.toLowerCase().includes(q) ||
        st.username.toLowerCase().includes(q) ||
        (st.phoneNumber ?? '').toLowerCase().includes(q) ||
        st.staffId.toLowerCase().includes(q) ||
        st.primaryRole.toLowerCase().includes(q)
    );
  }, [schoolDetail?.staff, detailSearch]);

  const filteredStudents = useMemo(() => {
    const list = schoolDetail?.students ?? [];
    const q = detailSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        (s.guardianPhone ?? '').toLowerCase().includes(q)
    );
  }, [schoolDetail?.students, detailSearch]);

  const openSchoolDetail = (school: SchoolSummaryItem) => {
    setSelectedSchoolId(school.id);
    setSubTab('OVERVIEW');
    setDetailSearch('');
    setDetailNotice(null);
  };

  const handleToggleSchoolActive = async (school: SchoolSummaryItem) => {
    const isCurrentlyActive = school.status.toUpperCase() !== 'INACTIVE';
    const nextStatus: SchoolStatus = isCurrentlyActive ? 'INACTIVE' : 'ACTIVE';
    setTogglingStatus(true);
    setDetailNotice(null);
    try {
      const updated = await adminApi.updateSchoolStatus(school.id, nextStatus);
      setDetailNotice(
        updated.status === 'INACTIVE'
          ? `${updated.name} deactivated — logins for this school are now blocked.`
          : `${updated.name} activated — staff and students can now sign in.`
      );
      await Promise.all([refreshDetail(), refreshSchools()]);
    } catch (err) {
      setDetailNotice(err instanceof Error ? err.message : 'Unable to update school status.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const openStaffManageModal = (member: SchoolStaffMemberItem) => {
    setSelectedStaff(member);
    setStaffRoleInput(member.primaryRole || 'TEACHER');
    setStaffPhoneInput(member.phoneNumber ?? '');
    setStaffActiveInput(member.active);
    setStaffNewPassword('');
    setStaffModalError(null);
  };

  const handleSaveStaffUpdates = async () => {
    if (!selectedStaff) return;
    setSavingStaff(true);
    setStaffModalError(null);
    try {
      await adminApi.updateUser(selectedStaff.userId, {
        phoneNumber: staffPhoneInput.trim() || undefined,
        active: staffActiveInput,
        role: staffRoleInput,
      });
      if (staffNewPassword.trim().length > 0) {
        if (staffNewPassword.trim().length < 6) {
          setStaffModalError('New password must be at least 6 characters.');
          setSavingStaff(false);
          return;
        }
        await adminApi.resetUserPassword(selectedStaff.userId, staffNewPassword.trim());
      }
      setDetailNotice(`Updated ${selectedStaff.fullName}.`);
      setSelectedStaff(null);
      await Promise.all([refreshDetail(), refreshSchools()]);
    } catch (err) {
      setStaffModalError(err instanceof Error ? err.message : 'Unable to update staff account.');
    } finally {
      setSavingStaff(false);
    }
  };

  // =====================================================================
  // LEVEL 2: SCHOOL DETAIL VIEW
  // =====================================================================
  if (selectedSchoolId !== null) {
    const school = schoolDetail?.school;
    const badge = statusBadgeStyle(school?.status ?? 'ACTIVE');
    const isSchoolActive = (school?.status ?? 'ACTIVE').toUpperCase() !== 'INACTIVE';

    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={detailRefreshing}
            onRefresh={() => {
              void refreshDetail();
              void refreshSchools();
            }}
          />
        }
      >
        <View style={styles.inner}>
          {/* Back button */}
          <Pressable
            onPress={() => {
              setSelectedSchoolId(null);
              setDetailNotice(null);
            }}
            style={styles.backRow}
          >
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
              All Schools
            </Text>
          </Pressable>

          {detailError ? (
            <ErrorBanner message={detailError} onRetry={() => void refreshDetail()} />
          ) : null}

          {detailNotice ? (
            <View
              style={[
                styles.noticeBox,
                { backgroundColor: colors.successBg, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                {detailNotice}
              </Text>
            </View>
          ) : null}

          {detailLoading && !school ? (
            <>
              <SkeletonCard height={130} />
              <SkeletonCard height={220} />
            </>
          ) : school ? (
            <>
              {/* Header Card with Activate / Deactivate Toggle */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                      {school.name}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {school.registrationNumber ?? 'No Reg #'} ·{' '}
                      {formatSchoolType(school.schoolType)}
                      {school.location ? ` · ${school.location}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.toggleRow,
                    { borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        { color: colors.textPrimary, fontWeight: '600' },
                      ]}
                    >
                      {isSchoolActive ? 'School Access Enabled' : 'School Access Suspended'}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {isSchoolActive
                        ? 'Toggle off to immediately block all logins for this school.'
                        : 'Toggle on to restore staff and student access.'}
                    </Text>
                  </View>
                  <Switch
                    disabled={togglingStatus}
                    value={isSchoolActive}
                    onValueChange={() => void handleToggleSchoolActive(school)}
                    trackColor={{ false: colors.border, true: '#16A34A' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>

              {/* Sub-tabs: Overview | Leadership & Staff | Students */}
              <View
                style={[
                  styles.subTabsBar,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                {(
                  [
                    { key: 'OVERVIEW', label: 'Overview' },
                    { key: 'STAFF', label: `Leadership & Staff (${schoolDetail?.staff.length ?? 0})` },
                    { key: 'STUDENTS', label: `Students (${schoolDetail?.students.length ?? 0})` },
                  ] as const
                ).map((tab) => {
                  const active = subTab === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      onPress={() => {
                        setSubTab(tab.key);
                        setDetailSearch('');
                      }}
                      style={[
                        styles.subTabBtn,
                        active && { backgroundColor: '#DC2626' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.subTabLabel,
                          { color: active ? '#FFFFFF' : colors.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* SUB-TAB 1: OVERVIEW */}
              {subTab === 'OVERVIEW' ? (
                <View style={styles.stack}>
                  <View style={styles.kpiRow}>
                    <MiniMetric
                      label="Head"
                      value={String(school.headCount)}
                      colors={colors}
                    />
                    <MiniMetric
                      label="Staff"
                      value={String(school.staffCount)}
                      colors={colors}
                    />
                    <MiniMetric
                      label="Students"
                      value={String(school.studentCount)}
                      colors={colors}
                    />
                    <MiniMetric
                      label="Open Tickets"
                      value={String(school.openTickets)}
                      colors={colors}
                      highlight={school.openTickets > 0}
                    />
                  </View>

                  {/* Head Contact Details Card */}
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        styles.eyebrow,
                        { color: colors.textSecondary },
                      ]}
                    >
                      SCHOOL HEAD CONTACT
                    </Text>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {school.headName || 'No Head Assigned'}
                    </Text>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                      Phone: {school.headPhone || '—'}
                    </Text>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                      Email: {school.headEmail || '—'}
                    </Text>
                  </View>

                  {/* Quick Actions */}
                  <View style={styles.rowGap}>
                    {onCreateTicketForSchool ? (
                      <Pressable
                        onPress={() => onCreateTicketForSchool(school.id)}
                        style={({ pressed }) => [
                          styles.redBtn,
                          styles.flex,
                          { opacity: pressed ? 0.85 : 1 },
                        ]}
                      >
                        <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
                        <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                          Create Ticket for {school.name}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {/* SUB-TAB 2: LEADERSHIP & STAFF */}
              {subTab === 'STAFF' ? (
                <View style={styles.stack}>
                  <View
                    style={[
                      styles.searchBar,
                      { backgroundColor: colors.inputBg, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
                    <TextInput
                      value={detailSearch}
                      onChangeText={setDetailSearch}
                      placeholder="Search staff name, role, phone, or ID..."
                      placeholderTextColor={colors.textSecondary}
                      style={[styles.searchInput, { color: colors.textPrimary }]}
                    />
                  </View>

                  {filteredStaff.length === 0 ? (
                    <EmptyState
                      icon="people-outline"
                      title="No staff members match"
                      description="Adjust your search filter or have the School Head add staff accounts."
                    />
                  ) : (
                    filteredStaff.map((member) => (
                      <Pressable
                        key={member.userId}
                        onPress={() => openStaffManageModal(member)}
                        style={({ pressed }) => [
                          styles.card,
                          {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <View style={styles.flex}>
                            <Text
                              style={[
                                TYPOGRAPHY.body,
                                { color: colors.textPrimary, fontWeight: '700' },
                              ]}
                            >
                              {member.fullName}
                            </Text>
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                              @{member.username}
                              {member.phoneNumber ? ` · ${member.phoneNumber}` : ''} ·{' '}
                              {member.staffId}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statusBadge,
                              {
                                backgroundColor: member.active ? colors.pillBg : '#FEE2E2',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusBadgeText,
                                {
                                  color: member.active ? colors.pillText : '#DC2626',
                                },
                              ]}
                            >
                              {member.active ? member.primaryRole : 'DISABLED'}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    ))
                  )}
                </View>
              ) : null}

              {/* SUB-TAB 3: STUDENTS */}
              {subTab === 'STUDENTS' ? (
                <View style={styles.stack}>
                  <View
                    style={[
                      styles.searchBar,
                      { backgroundColor: colors.inputBg, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
                    <TextInput
                      value={detailSearch}
                      onChangeText={setDetailSearch}
                      placeholder="Search student name, ID, or class..."
                      placeholderTextColor={colors.textSecondary}
                      style={[styles.searchInput, { color: colors.textPrimary }]}
                    />
                  </View>

                  {filteredStudents.length === 0 ? (
                    <EmptyState
                      icon="school-outline"
                      title="No students found"
                      description="Students enrolled under this school tenant will appear here."
                    />
                  ) : (
                    filteredStudents.map((st) => (
                      <View
                        key={st.studentId}
                        style={[
                          styles.card,
                          { backgroundColor: colors.card, borderColor: colors.border },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <View style={styles.flex}>
                            <Text
                              style={[
                                TYPOGRAPHY.body,
                                { color: colors.textPrimary, fontWeight: '700' },
                              ]}
                            >
                              {st.fullName}
                            </Text>
                            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                              {st.admissionNumber} · {st.className}
                              {st.guardianPhone ? ` · Guardian: ${st.guardianPhone}` : ''}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statusBadge,
                              {
                                backgroundColor:
                                  st.status === 'ACTIVE' ? '#DCFCE7' : colors.pillBg,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusBadgeText,
                                {
                                  color:
                                    st.status === 'ACTIVE' ? '#16A34A' : colors.textSecondary,
                                },
                              ]}
                            >
                              {st.status}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              ) : null}
            </>
          ) : null}
        </View>

        {/* STAFF MEMBER EDIT / PASSWORD RESET MODAL */}
        <Modal
          visible={selectedStaff !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedStaff(null)}
        >
          <KeyboardAvoidingView
            style={styles.modalBackdrop}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedStaff(null)} />
            {selectedStaff ? (
              <View
                style={[
                  styles.modalCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {selectedStaff.fullName}
                    </Text>
                    <Pressable onPress={() => setSelectedStaff(null)}>
                      <Ionicons name="close" size={20} color={colors.textSecondary} />
                    </Pressable>
                  </View>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    @{selectedStaff.username} · {selectedStaff.email}
                  </Text>

                  {staffModalError ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>
                      {staffModalError}
                    </Text>
                  ) : null}

                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                      Account Active
                    </Text>
                    <Switch
                      value={staffActiveInput}
                      onValueChange={setStaffActiveInput}
                      trackColor={{ false: colors.border, true: '#16A34A' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Phone Number
                  </Text>
                  <TextInput
                    value={staffPhoneInput}
                    onChangeText={setStaffPhoneInput}
                    placeholder="e.g. 0771234567"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="phone-pad"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                      },
                    ]}
                  />

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Role</Text>
                  <View style={styles.rolesGrid}>
                    {ASSIGNABLE_SCHOOL_ROLES.map((r) => {
                      const active = staffRoleInput === r;
                      return (
                        <Pressable
                          key={r}
                          onPress={() => setStaffRoleInput(r)}
                          style={[
                            styles.roleChip,
                            {
                              backgroundColor: active ? '#DC2626' : colors.background,
                              borderColor: active ? '#DC2626' : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              { color: active ? '#FFFFFF' : colors.textPrimary },
                            ]}
                          >
                            {r}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Reset Password (leave blank to keep current)
                  </Text>
                  <TextInput
                    value={staffNewPassword}
                    onChangeText={setStaffNewPassword}
                    placeholder="New temporary password (min 6 chars)"
                    placeholderTextColor={colors.textSecondary}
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
                    disabled={savingStaff}
                    onPress={() => void handleSaveStaffUpdates()}
                    style={[styles.redBtn, { paddingVertical: 12, opacity: savingStaff ? 0.65 : 1 }]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                      {savingStaff ? 'Saving...' : 'Save Account Changes'}
                    </Text>
                  </Pressable>
                </ScrollView>
              </View>
            ) : null}
          </KeyboardAvoidingView>
        </Modal>
      </ScrollView>
    );
  }

  // =====================================================================
  // LEVEL 1: SCHOOLS DIRECTORY
  // =====================================================================
  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={schoolsRefreshing} onRefresh={() => void refreshSchools()} />
      }
    >
      <View style={styles.inner}>
        {/* Header + Register School */}
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              Schools Directory
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Select a school tenant to view leadership, staff, students, or toggle access.
            </Text>
          </View>
          <Pressable
            onPress={() => setRegisterOpen(true)}
            style={({ pressed }) => [styles.redBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" />
            <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
              Register School
            </Text>
          </Pressable>
        </View>

        {schoolsError ? (
          <ErrorBanner message={schoolsError} onRetry={() => void refreshSchools()} />
        ) : null}

        {/* Search + Sort Controls */}
        <View style={styles.rowGap}>
          <View
            style={[
              styles.searchBar,
              styles.flex,
              { backgroundColor: colors.inputBg, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search school, reg #, location, or Head..."
              placeholderTextColor={colors.textSecondary}
              style={[styles.searchInput, { color: colors.textPrimary }]}
            />
          </View>

          <Pressable
            onPress={() => setSortMode((prev) => (prev === 'ALPHA' ? 'RECENT' : 'ALPHA'))}
            style={[
              styles.sortBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="swap-vertical-outline" size={15} color={colors.textPrimary} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
              {sortMode === 'ALPHA' ? 'A–Z' : 'Recent'}
            </Text>
          </Pressable>
        </View>

        {/* Schools List */}
        {schoolsLoading && !schools ? (
          <>
            <SkeletonCard height={116} />
            <SkeletonCard height={116} />
          </>
        ) : filteredSchools.length === 0 ? (
          <EmptyState
            icon="business-outline"
            title="No schools found"
            description="Register your first tenant school to provision its School Head account."
            actionLabel="+ Register School"
            onAction={() => setRegisterOpen(true)}
          />
        ) : (
          filteredSchools.map((school) => {
            const badge = statusBadgeStyle(school.status);
            return (
              <Pressable
                key={school.id}
                onPress={() => openSchoolDetail(school)}
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text
                      style={[
                        TYPOGRAPHY.sectionTitle,
                        { color: colors.textPrimary, fontSize: 16 },
                      ]}
                    >
                      {school.name}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {school.registrationNumber ?? 'No Reg #'} ·{' '}
                      {formatSchoolType(school.schoolType)}
                      {school.location ? ` · ${school.location}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <View style={[styles.countsFooter, { borderTopColor: colors.border }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                    {school.headCount} Head • {school.staffCount} Staff • {school.studentCount}{' '}
                    Students
                  </Text>
                  <View style={styles.rowCenter}>
                    {school.openTickets > 0 ? (
                      <View style={[styles.statusBadge, { backgroundColor: '#FEF2F2' }]}>
                        <Text style={[styles.statusBadgeText, { color: '#DC2626' }]}>
                          {school.openTickets} open
                        </Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      <RegisterSchoolModal
        visible={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onRegistered={() => {
          void refreshSchools();
        }}
      />
    </ScrollView>
  );
}

function MiniMetric({
  label,
  value,
  colors,
  highlight = false,
}: {
  label: string;
  value: string;
  colors: { card: string; border: string; textPrimary: string; textSecondary: string };
  highlight?: boolean;
}) {
  return (
    <View
      style={[
        styles.miniMetric,
        {
          backgroundColor: colors.card,
          borderColor: highlight ? '#DC2626' : colors.border,
        },
      ]}
    >
      <Text
        style={[
          TYPOGRAPHY.sectionTitle,
          { color: highlight ? '#DC2626' : colors.textPrimary, fontSize: 18 },
        ]}
      >
        {value}
      </Text>
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
    </View>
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
  flex: { flex: 1 },
  stack: { gap: SPACING.sm },
  eyebrow: { letterSpacing: 0.8, fontWeight: '700' },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  redBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 3,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: 8,
  },
  statusBadge: {
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  countsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    marginTop: 4,
  },
  subTabsBar: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    borderRadius: RADII.sm,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTabLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  miniMetric: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
    alignItems: 'center',
    gap: 2,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  roleChip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
});
