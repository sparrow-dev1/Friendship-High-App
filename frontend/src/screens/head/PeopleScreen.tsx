import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { academicsApi, financeApi, headApi } from '../../api/endpoints';
import {
  AssignableLeadershipRole,
  StaffDirectoryItem,
  StaffLifecycleStatus,
  StudentDirectoryItem,
  StudentLifecycleStatus,
  StudentStatementResponse,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { formatRoleLabel } from '../../auth/roleTabs';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { PROGRESS_HIGH_COLOR, PROGRESS_LOW_COLOR } from '../../components/ProgressRing';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { AddStaffModal, AddStudentModal } from './HeadQuickAddModals';

interface PeopleScreenProps {
  onBack: () => void;
  onDirectoryChanged?: () => void;
  onDraftInAi: (prompt: string) => void;
}

type PeopleTab = 'STAFF' | 'STUDENTS';
type StatusFilter = 'ALL' | 'PRESENT' | 'ABSENT';
type StaffDeptCategory = 'ALL' | 'TEACHING' | 'ADMINISTRATION' | 'NON_TEACHING';

const ADMIN_ROLES_SET = new Set([
  'HEAD',
  'DEPUTY_HEAD',
  'BURSAR',
  'ACCOUNTS_CLERK',
  'RECEPTIONIST',
  'SENIOR_MASTER',
  'SENIOR_WOMAN',
]);

const TEACHING_ROLES_SET = new Set(['TEACHER', 'HOD']);

function getStaffCategory(staff: StaffDirectoryItem): Exclude<StaffDeptCategory, 'ALL'> {
  const dept = (staff.department || '').trim().toLowerCase();
  if (dept === 'non-teaching' || dept === 'non teaching' || dept === 'support') {
    return 'NON_TEACHING';
  }
  if (
    staff.employmentType === 'STUDENT_TEACHER' ||
    dept === 'teaching' ||
    staff.roles.some((r) => TEACHING_ROLES_SET.has(r))
  ) {
    return 'TEACHING';
  }
  if (dept === 'administration' || staff.roles.some((r) => ADMIN_ROLES_SET.has(r))) {
    return 'ADMINISTRATION';
  }
  return 'TEACHING';
}

function formatCategoryLabel(cat: Exclude<StaffDeptCategory, 'ALL'>): string {
  if (cat === 'TEACHING') return 'Teaching';
  if (cat === 'ADMINISTRATION') return 'Administration';
  return 'Non-Teaching';
}

const ASSIGNABLE_ROLES: { value: AssignableLeadershipRole; label: string }[] = [
  { value: 'DEPUTY_HEAD', label: 'Deputy Head' },
  { value: 'SENIOR_MASTER', label: 'Senior Master' },
  { value: 'BURSAR', label: 'Bursar' },
  { value: 'ACCOUNTS_CLERK', label: 'Accounts Clerk' },
];

const STAFF_EXIT_STATUSES: { value: StaffLifecycleStatus; label: string }[] = [
  { value: 'ON_LEAVE', label: 'On Leave' },
  { value: 'TRANSFERRED', label: 'Transferred' },
  { value: 'RESIGNED', label: 'Resigned' },
  { value: 'RETIRED', label: 'Retired' },
  { value: 'COMPLETED', label: 'Completed' },
];

const STUDENT_EXIT_STATUSES: { value: StudentLifecycleStatus; label: string }[] = [
  { value: 'TRANSFERRED_OUT', label: 'Transferred Out' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'GRADUATED', label: 'Graduated' },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function PeopleScreen({
  onBack,
  onDirectoryChanged,
  onDraftInAi,
}: PeopleScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isDeputy = user?.primaryRole === 'DEPUTY_HEAD';
  const isHead = user?.primaryRole === 'HEAD';

  const [activeTab, setActiveTab] = useState<PeopleTab>('STAFF');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [studentTeachersOnly, setStudentTeachersOnly] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState<StaffDeptCategory>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const [selectedStaff, setSelectedStaff] = useState<StaffDirectoryItem | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentDirectoryItem | null>(null);
  const [studentStatement, setStudentStatement] = useState<StudentStatementResponse | null>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);

  const [showRolePicker, setShowRolePicker] = useState(false);
  const [showClassesDetail, setShowClassesDetail] = useState(false);
  const [showStaffStatusForm, setShowStaffStatusForm] = useState(false);
  const [staffExitStatus, setStaffExitStatus] = useState<StaffLifecycleStatus>('COMPLETED');
  const [staffEndDate, setStaffEndDate] = useState(todayIso());
  const [handoverToUserId, setHandoverToUserId] = useState<number | undefined>(undefined);
  const [savingStaffStatus, setSavingStaffStatus] = useState(false);

  const [showTransferForm, setShowTransferForm] = useState(false);
  const [studentExitStatus, setStudentExitStatus] = useState<StudentLifecycleStatus>('TRANSFERRED_OUT');
  const [transferSchool, setTransferSchool] = useState('');
  const [studentEffectiveDate, setStudentEffectiveDate] = useState(todayIso());
  const [savingStudentStatus, setSavingStudentStatus] = useState(false);

  const [assigningRole, setAssigningRole] = useState(false);
  const [modalNotice, setModalNotice] = useState<string | null>(null);

  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(async () => {
    const [directory, attendance, classes] = await Promise.all([
      headApi.getDirectory(),
      headApi.getAttendanceToday(),
      academicsApi.getClasses(true),
    ]);
    return { directory, attendance, classes };
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    data?.classes.forEach((c) => {
      if (c.displayName) set.add(c.displayName);
    });
    data?.directory.students.forEach((s) => {
      if (s.className && s.className !== 'Unassigned') {
        set.add(s.className);
      }
    });
    return Array.from(set);
  }, [data]);

  // Build fast lookup sets for today's attendance
  const absentStaffIds = useMemo(() => {
    const ids = new Set<number>();
    data?.attendance.absentStaff.forEach((p) => ids.add(p.id));
    return ids;
  }, [data]);

  const absentStudentIds = useMemo(() => {
    const ids = new Set<number>();
    data?.attendance.absentStudents.forEach((p) => ids.add(p.id));
    return ids;
  }, [data]);

  const isStaffPresentToday = (staff: StaffDirectoryItem) =>
    staff.active && !absentStaffIds.has(staff.userId);

  const isStudentPresentToday = (student: StudentDirectoryItem) =>
    !absentStudentIds.has(student.studentId);

  // Load read-only USD / ZiG fee summary when a student modal opens (HEAD only — hidden from DEPUTY_HEAD)
  useEffect(() => {
    let mounted = true;
    setStudentStatement(null);
    setModalNotice(null);
    setShowTransferForm(false);
    setTransferSchool(selectedStudent?.transferSchool ?? '');
    setStudentEffectiveDate(selectedStudent?.effectiveDate ?? todayIso());
    setStudentExitStatus('TRANSFERRED_OUT');
    if (!isHead || !selectedStudent?.enrollmentId) {
      setLoadingStatement(false);
      return;
    }
    setLoadingStatement(true);
    void financeApi
      .getStudentStatement(selectedStudent.enrollmentId)
      .then((stmt) => {
        if (mounted) setStudentStatement(stmt);
      })
      .catch(() => {
        if (mounted) setStudentStatement(null);
      })
      .finally(() => {
        if (mounted) setLoadingStatement(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedStudent]);

  useEffect(() => {
    setShowRolePicker(false);
    setShowClassesDetail(false);
    setShowStaffStatusForm(false);
    setHandoverToUserId(undefined);
    setStaffEndDate(selectedStaff?.endDate ?? todayIso());
    setStaffExitStatus(
      selectedStaff?.employmentType === 'STUDENT_TEACHER' ? 'COMPLETED' : 'TRANSFERRED'
    );
    setModalNotice(null);
  }, [selectedStaff]);

  const activeStaffCount = useMemo(
    () => (data?.directory.staff ?? []).filter((s) => s.active && s.status === 'ACTIVE').length,
    [data]
  );

  const activeStudentCount = useMemo(
    () => (data?.directory.students ?? []).filter((s) => s.status === 'ACTIVE').length,
    [data]
  );

  const activeHandoverCandidates = useMemo(
    () =>
      (data?.directory.staff ?? []).filter(
        (s) =>
          s.active &&
          s.status === 'ACTIVE' &&
          s.userId !== selectedStaff?.userId &&
          getStaffCategory(s) === 'TEACHING'
      ),
    [data, selectedStaff]
  );

  const filteredStaff = useMemo(() => {
    const list = data?.directory.staff ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      const isActiveRecord = s.active && s.status === 'ACTIVE';
      if (showArchived ? isActiveRecord : !isActiveRecord) return false;
      if (isDeputy && studentTeachersOnly && s.employmentType !== 'STUDENT_TEACHER') return false;
      if (!showArchived) {
        const present = isStaffPresentToday(s);
        if (statusFilter === 'PRESENT' && !present) return false;
        if (statusFilter === 'ABSENT' && present) return false;
      }
      if (departmentFilter !== 'ALL' && getStaffCategory(s) !== departmentFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.ecNumber.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.roles.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [
    data,
    searchQuery,
    statusFilter,
    showArchived,
    isDeputy,
    studentTeachersOnly,
    departmentFilter,
    absentStaffIds,
  ]);

  const filteredStudents = useMemo(() => {
    const list = data?.directory.students ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      const isActiveRecord = s.status === 'ACTIVE';
      if (showArchived ? isActiveRecord : !isActiveRecord) return false;
      if (!showArchived) {
        const present = isStudentPresentToday(s);
        if (statusFilter === 'PRESENT' && !present) return false;
        if (statusFilter === 'ABSENT' && present) return false;
      }
      if (classFilter !== 'ALL' && s.className !== classFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, statusFilter, showArchived, classFilter, absentStudentIds]);

  const handleSaveStaffStatus = async (overrideStatus?: StaffLifecycleStatus) => {
    if (!selectedStaff) return;
    const nextStatus = overrideStatus ?? staffExitStatus;
    setSavingStaffStatus(true);
    setModalNotice(null);
    try {
      const updated = await headApi.updateStaffStatus(selectedStaff.userId, {
        status: nextStatus,
        endDate: nextStatus === 'ACTIVE' ? undefined : staffEndDate.trim() || todayIso(),
        handoverToUserId: nextStatus === 'ACTIVE' ? undefined : handoverToUserId,
      });
      setNotice(
        `${updated.fullName} marked as ${formatStatusLabel(updated.status)}${
          !updated.active ? ' (login revoked, records preserved).' : '.'
        }`
      );
      setSelectedStaff(null);
      void refresh();
      onDirectoryChanged?.();
    } catch (err) {
      setModalNotice(err instanceof Error ? err.message : 'Unable to update staff status.');
    } finally {
      setSavingStaffStatus(false);
    }
  };

  const handleSaveStudentStatus = async (overrideStatus?: StudentLifecycleStatus) => {
    if (!selectedStudent) return;
    const nextStatus = overrideStatus ?? studentExitStatus;
    setSavingStudentStatus(true);
    setModalNotice(null);
    try {
      const updated = await headApi.updateStudentStatus(selectedStudent.studentId, {
        status: nextStatus,
        transferSchool:
          nextStatus === 'TRANSFERRED_OUT' ? transferSchool.trim() || undefined : undefined,
        effectiveDate:
          nextStatus === 'ACTIVE' ? undefined : studentEffectiveDate.trim() || todayIso(),
      });
      setNotice(
        `${updated.fullName} marked as ${formatStatusLabel(updated.status)} (historical marks & receipts preserved).`
      );
      setSelectedStudent(null);
      void refresh();
      onDirectoryChanged?.();
    } catch (err) {
      setModalNotice(err instanceof Error ? err.message : 'Unable to update student status.');
    } finally {
      setSavingStudentStatus(false);
    }
  };

  const formatFeesOutstandingReminder = (): string => {
    if (loadingStatement) return 'Checking fee balances...';
    if (!studentStatement || studentStatement.balances.length === 0) {
      return 'No outstanding USD or ZiG balance recorded.';
    }
    const usd = studentStatement.balances.find((b) => b.currency === 'USD');
    const zig = studentStatement.balances.find((b) => b.currency === 'ZiG');
    const usdOut = usd ? Number(usd.outstandingBalance || 0).toFixed(2) : '0.00';
    const zigOut = zig ? Number(zig.outstandingBalance || 0).toFixed(2) : '0.00';
    return `Read-only fee reminder — Outstanding: USD $${usdOut} · ZiG ${zigOut}`;
  };

  const handleCreated = (msg: string) => {
    setNotice(msg);
    void refresh();
    onDirectoryChanged?.();
  };

  const handleAssignRole = async (role: AssignableLeadershipRole) => {
    if (!selectedStaff) return;
    setAssigningRole(true);
    setModalNotice(null);
    try {
      await headApi.assignStaffRole(selectedStaff.userId, role);
      setModalNotice(`Assigned ${formatRoleLabel(role)} to ${selectedStaff.fullName}.`);
      setShowRolePicker(false);
      void refresh();
      onDirectoryChanged?.();
    } catch (err) {
      setModalNotice(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setAssigningRole(false);
    }
  };

  const formatFeesPaid = (): string => {
    if (loadingStatement) return 'Loading...';
    if (!studentStatement || studentStatement.balances.length === 0) {
      return 'USD $0 · ZiG 0';
    }
    const usd = studentStatement.balances.find((b) => b.currency === 'USD');
    const zig = studentStatement.balances.find((b) => b.currency === 'ZiG');
    const usdPaid = usd ? `$${Number(usd.totalVerifiedPaid || 0).toFixed(0)}` : '$0';
    const zigPaid = zig ? `ZiG ${Number(zig.totalVerifiedPaid || 0).toFixed(0)}` : 'ZiG 0';
    return `USD ${usdPaid} · ${zigPaid}`;
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <Pressable onPress={onBack} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
        </Pressable>

        <View style={styles.rowBetween}>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary, flex: 1 }]}>
            Staff &amp; Students
          </Text>
          {isHead ? (
            <Pressable
              onPress={() => (activeTab === 'STAFF' ? setAddStaffOpen(true) : setAddStudentOpen(true))}
              style={[styles.addBtn, { backgroundColor: colors.primaryButtonBg }]}
            >
              <Ionicons name="add" size={16} color={colors.primaryButtonText} />
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '600' }]}>
                {activeTab === 'STAFF' ? 'Add Staff' : 'Add Student'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {notice ? (
          <View
            style={[
              styles.notice,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {/* Mutually Exclusive Segmented Tabs: Staff | Students */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => setActiveTab('STAFF')}
            style={[
              styles.segmentBtn,
              activeTab === 'STAFF' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: activeTab === 'STAFF' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '700',
                },
              ]}
            >
              Staff · {activeStaffCount}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab('STUDENTS')}
            style={[
              styles.segmentBtn,
              activeTab === 'STUDENTS' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: activeTab === 'STUDENTS' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '700',
                },
              ]}
            >
              Students · {activeStudentCount}
            </Text>
          </Pressable>
        </View>

        {/* Search Bar */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={
              activeTab === 'STAFF'
                ? 'Search by name, EC number, or role...'
                : 'Search by name, Student ID, or class...'
            }
            placeholderTextColor={colors.textSecondary}
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Quick Status Filter Chips + Student Teachers + Past / Archived */}
        <View style={styles.filterRow}>
          {!showArchived
            ? (['ALL', 'PRESENT', 'ABSENT'] as const).map((status) => {
                const active = statusFilter === status;
                return (
                  <Pressable
                    key={status}
                    onPress={() => setStatusFilter(status)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.primaryButtonBg : colors.card,
                        borderColor: active ? colors.primaryButtonBg : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        {
                          color: active ? colors.primaryButtonText : colors.textPrimary,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {status === 'ALL' ? 'All' : status === 'PRESENT' ? 'Present' : 'Absent'}
                    </Text>
                  </Pressable>
                );
              })
            : null}

          {isDeputy && activeTab === 'STAFF' ? (
            <Pressable
              onPress={() => setStudentTeachersOnly((prev) => !prev)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: studentTeachersOnly ? colors.primaryButtonBg : colors.card,
                  borderColor: studentTeachersOnly ? colors.primaryButtonBg : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  {
                    color: studentTeachersOnly ? colors.primaryButtonText : colors.textPrimary,
                    fontWeight: '600',
                  },
                ]}
              >
                Student Teachers
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setShowArchived((prev) => !prev)}
            style={[
              styles.filterChip,
              {
                backgroundColor: showArchived ? colors.primaryButtonBg : colors.card,
                borderColor: showArchived ? colors.primaryButtonBg : colors.border,
              },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: showArchived ? colors.primaryButtonText : colors.textSecondary,
                  fontWeight: '600',
                },
              ]}
            >
              Past / Archived
            </Text>
          </Pressable>
        </View>

        {/* Secondary Filter: Department (Staff: Teaching | Administration | Non-Teaching) or Class (Students) */}
        {activeTab === 'STAFF' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.secondaryFilterRow}
          >
            {(
              [
                { value: 'ALL', label: 'All Departments' },
                { value: 'TEACHING', label: 'Teaching' },
                { value: 'ADMINISTRATION', label: 'Administration' },
                { value: 'NON_TEACHING', label: 'Non-Teaching' },
              ] as const
            ).map((dept) => {
              const active = departmentFilter === dept.value;
              return (
                <Pressable
                  key={dept.value}
                  onPress={() => setDepartmentFilter(dept.value)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primaryButtonBg : colors.card,
                      borderColor: active ? colors.primaryButtonBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color: active ? colors.primaryButtonText : colors.textPrimary,
                        fontWeight: '600',
                      },
                    ]}
                  >
                    {dept.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : activeTab === 'STUDENTS' && classOptions.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.secondaryFilterRow}
          >
            <Pressable
              onPress={() => setClassFilter('ALL')}
              style={[
                styles.filterChip,
                {
                  backgroundColor: classFilter === 'ALL' ? colors.primaryButtonBg : colors.card,
                  borderColor: classFilter === 'ALL' ? colors.primaryButtonBg : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  {
                    color: classFilter === 'ALL' ? colors.primaryButtonText : colors.textPrimary,
                    fontWeight: '600',
                  },
                ]}
              >
                All Classes
              </Text>
            </Pressable>
            {classOptions.map((cls) => {
              const active = classFilter === cls;
              return (
                <Pressable
                  key={cls}
                  onPress={() => setClassFilter(cls)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primaryButtonBg : colors.card,
                      borderColor: active ? colors.primaryButtonBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color: active ? colors.primaryButtonText : colors.textPrimary,
                        fontWeight: '600',
                      },
                    ]}
                  >
                    {cls}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Mutually Exclusive List */}
        {loading && !data ? (
          <View style={styles.list}>
            <SkeletonCard height={68} />
            <SkeletonCard height={68} />
            <SkeletonCard height={68} />
          </View>
        ) : activeTab === 'STAFF' ? (
          filteredStaff.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No matching staff"
              description="Try adjusting your search or attendance filter."
            />
          ) : (
            <View style={styles.list}>
              {filteredStaff.map((staff) => {
                const present = isStaffPresentToday(staff);
                const roleLabel =
                  staff.roles.length > 0
                    ? staff.roles[0].replace(/_/g, ' ')
                    : staff.department;
                return (
                  <Pressable
                    key={staff.userId}
                    onPress={() => setSelectedStaff(staff)}
                    style={({ pressed }) => [
                      styles.personRow,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {staff.ecNumber}
                        {staff.employmentType === 'STUDENT_TEACHER' ? ' · Student Teacher' : ''}
                      </Text>
                      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                        {staff.fullName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {roleLabel}
                        {staff.institution ? ` · ${staff.institution}` : ''}
                      </Text>
                    </View>
                    {staff.active && staff.status === 'ACTIVE' ? (
                      <AttendancePill present={present} />
                    ) : (
                      <ArchivedStatusPill label={formatStatusLabel(staff.status)} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          )
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            icon="school-outline"
            title="No matching students"
            description="Try adjusting your search or attendance filter."
          />
        ) : (
          <View style={styles.list}>
            {filteredStudents.map((student) => {
              const present = isStudentPresentToday(student);
              return (
                <Pressable
                  key={student.studentId}
                  onPress={() => setSelectedStudent(student)}
                  style={({ pressed }) => [
                    styles.personRow,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {student.studentCode}
                    </Text>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {student.fullName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {student.className}
                      {student.transferSchool ? ` · → ${student.transferSchool}` : ''}
                    </Text>
                  </View>
                  {student.status === 'ACTIVE' ? (
                    <AttendancePill present={present} />
                  ) : (
                    <ArchivedStatusPill label={formatStatusLabel(student.status)} />
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* STUDENT CENTERED POP-UP MODAL */}
      <Modal
        visible={Boolean(selectedStudent)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedStudent(null)} />
          {selectedStudent ? (
            <View
              style={[
                styles.centerPopupCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <ScrollView
                contentContainerStyle={styles.popupScrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Header */}
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                      {selectedStudent.fullName}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {selectedStudent.studentCode} · {selectedStudent.className}
                    </Text>
                  </View>
                  <View style={styles.headerRight}>
                    {selectedStudent.status === 'ACTIVE' ? (
                      <AttendancePill present={isStudentPresentToday(selectedStudent)} />
                    ) : (
                      <ArchivedStatusPill label={formatStatusLabel(selectedStudent.status)} />
                    )}
                    <Pressable onPress={() => setSelectedStudent(null)} hitSlop={8}>
                      <Ionicons name="close" size={20} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                </View>

              {modalNotice ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                  {modalNotice}
                </Text>
              ) : null}

              {/* 2x2 Info Grid */}
              <View style={styles.infoGrid}>
                <View style={styles.infoGridRow}>
                  <InfoCell
                    label="Term Performance"
                    value={`${selectedStudent.performancePct}%`}
                  />
                  <InfoCell
                    label="Attendance"
                    value={`${selectedStudent.attendancePct}%`}
                  />
                </View>
                <View style={styles.infoGridRow}>
                  <InfoCell
                    label="Behaviour"
                    value="Good"
                    subtext="By subject teacher"
                  />
                  {isHead ? (
                    <InfoCell
                      label="Fees Paid"
                      value={formatFeesPaid()}
                      subtext="Read-only"
                    />
                  ) : (
                    <InfoCell
                      label="Class / Form"
                      value={selectedStudent.className}
                      subtext="Current term"
                    />
                  )}
                </View>
              </View>

              {/* Quick Actions Row */}
              {isDeputy ? (
                <View style={styles.sheetActionsRow}>
                  <Pressable
                    onPress={() => {
                      void Linking.openURL('tel:').catch(() => {
                        setModalNotice('Dialer unavailable on this device.');
                      });
                    }}
                    style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="call-outline" size={16} color={colors.textPrimary} />
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                      Call Guardian
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const st = selectedStudent;
                      setSelectedStudent(null);
                      onDraftInAi(
                        `Draft a formal student escalation memo to the School Head (Mrs Magwere) regarding ${st.fullName} (${st.studentCode}, ${st.className}) and save to Department Memos folder.`
                      );
                    }}
                    style={[
                      styles.sheetActionBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        borderColor: colors.primaryButtonBg,
                      },
                    ]}
                  >
                    <Ionicons name="arrow-up-circle-outline" size={16} color={colors.primaryButtonText} />
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '600' },
                      ]}
                    >
                      Escalate to Head
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={styles.sheetActionsRow}>
                    <Pressable
                      onPress={() => {
                        void Linking.openURL('tel:').catch(() => {
                          setModalNotice('Dialer unavailable on this device.');
                        });
                      }}
                      style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="call-outline" size={16} color={colors.textPrimary} />
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                        Call Guardian
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        const st = selectedStudent;
                        setSelectedStudent(null);
                        onDraftInAi(
                          `Summarize the current term report and performance for ${st.fullName} (${st.studentCode}, ${st.className}).`
                        );
                      }}
                      style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="document-text-outline" size={16} color={colors.textPrimary} />
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                        View Report
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        const st = selectedStudent;
                        setSelectedStudent(null);
                        onDraftInAi(
                          `Draft an official letter to the guardian of ${st.fullName} (${st.studentCode}, ${st.className}) and save to Official Letters folder.`
                        );
                      }}
                      style={[
                        styles.sheetActionBtn,
                        {
                          backgroundColor: colors.primaryButtonBg,
                          borderColor: colors.primaryButtonBg,
                        },
                      ]}
                    >
                      <Ionicons name="sparkles-outline" size={16} color={colors.primaryButtonText} />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryButtonText, fontWeight: '600' },
                        ]}
                      >
                        Draft Letter (AI)
                      </Text>
                    </Pressable>
                  </View>

                  {/* Transfer Student Action (HEAD only) */}
                  <Pressable
                    onPress={() => setShowTransferForm((prev) => !prev)}
                    style={[styles.lifecycleToggleBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="swap-horizontal-outline" size={16} color={colors.activeTab} />
                    <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                      {selectedStudent.status === 'ACTIVE'
                        ? 'Transfer Student / Update Status'
                        : `Status: ${formatStatusLabel(selectedStudent.status)} · Change`}
                    </Text>
                  </Pressable>
                </>
              )}

              {showTransferForm ? (
                <View style={[styles.inlineBox, { borderColor: colors.border }]}>
                  <View style={styles.filterRow}>
                    {STUDENT_EXIT_STATUSES.map((opt) => {
                      const active = studentExitStatus === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => setStudentExitStatus(opt.value)}
                          style={[
                            styles.filterChip,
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
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {studentExitStatus === 'TRANSFERRED_OUT' ? (
                    <TextInput
                      value={transferSchool}
                      onChangeText={setTransferSchool}
                      placeholder="Destination school (e.g. Prince Edward School)"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.modalInput,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                  ) : null}

                  <TextInput
                    value={studentEffectiveDate}
                    onChangeText={setStudentEffectiveDate}
                    placeholder="Effective date (YYYY-MM-DD)"
                    placeholderTextColor={colors.textSecondary}
                    style={[
                      styles.modalInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                      },
                    ]}
                  />

                  <View
                    style={[
                      styles.feeReminderBox,
                      { backgroundColor: colors.warningBg, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.warningText }]}>
                      {formatFeesOutstandingReminder()}
                    </Text>
                  </View>

                  <View style={styles.sheetActionsRow}>
                    <Pressable
                      disabled={savingStudentStatus}
                      onPress={() => void handleSaveStudentStatus()}
                      style={[
                        styles.sheetActionBtn,
                        {
                          backgroundColor: colors.primaryButtonBg,
                          borderColor: colors.primaryButtonBg,
                          opacity: savingStudentStatus ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryButtonText, fontWeight: '600' },
                        ]}
                      >
                        {savingStudentStatus ? 'Saving...' : 'Confirm Status'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        const st = selectedStudent;
                        const dest = transferSchool.trim() || 'the receiving school';
                        setSelectedStudent(null);
                        onDraftInAi(
                          `Draft an official Transfer Letter for ${st.fullName} (${st.studentCode}, ${st.className}) transferring to ${dest} effective ${studentEffectiveDate || todayIso()}, and save to Official Letters folder.`
                        );
                      }}
                      style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.textPrimary, fontWeight: '600' },
                        ]}
                      >
                        Draft Transfer Letter (AI)
                      </Text>
                    </Pressable>
                  </View>

                  {selectedStudent.status !== 'ACTIVE' ? (
                    <Pressable
                      disabled={savingStudentStatus}
                      onPress={() => void handleSaveStudentStatus('ACTIVE')}
                      style={[styles.lifecycleToggleBtn, { borderColor: colors.border }]}
                    >
                      <Text style={[TYPOGRAPHY.caption, { color: colors.successText, fontWeight: '600' }]}>
                        Reactivate Student
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* STAFF CENTERED POP-UP MODAL */}
      <Modal
        visible={Boolean(selectedStaff)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStaff(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedStaff(null)} />
          {selectedStaff ? (() => {
            const staffCat = getStaffCategory(selectedStaff);
            const isTeaching = staffCat === 'TEACHING';
            return (
              <View
                style={[
                  styles.centerPopupCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <ScrollView
                  contentContainerStyle={styles.popupScrollContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* Header */}
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                        {selectedStaff.fullName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {selectedStaff.ecNumber} · {formatCategoryLabel(staffCat)}
                        {selectedStaff.roles.length > 0
                          ? ` · ${selectedStaff.roles[0].replace(/_/g, ' ')}`
                          : ''}
                      </Text>
                    </View>
                    <View style={styles.headerRight}>
                      {selectedStaff.active && selectedStaff.status === 'ACTIVE' ? (
                        <AttendancePill present={isStaffPresentToday(selectedStaff)} />
                      ) : (
                        <ArchivedStatusPill label={formatStatusLabel(selectedStaff.status)} />
                      )}
                      <Pressable onPress={() => setSelectedStaff(null)} hitSlop={8}>
                        <Ionicons name="close" size={20} color={colors.textSecondary} />
                      </Pressable>
                    </View>
                  </View>

                  {modalNotice ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                      {modalNotice}
                    </Text>
                  ) : null}

                  {/* 2x2 Info Grid: Teaching vs Non-Teaching / Admin */}
                  {isTeaching ? (
                    <View style={styles.infoGrid}>
                      <View style={styles.infoGridRow}>
                        <InfoCell
                          label="Term Performance"
                          value={`${selectedStaff.performancePct}%`}
                        />
                        <InfoCell
                          label="Work Attendance"
                          value={`${selectedStaff.workAttendancePct}%`}
                        />
                      </View>
                      <View style={styles.infoGridRow}>
                        <InfoCell
                          label="Subjects Taught"
                          value={
                            selectedStaff.subjects.length > 0
                              ? selectedStaff.subjects.join(', ')
                              : 'Not assigned'
                          }
                        />
                        <InfoCell
                          label="Assigned Classes"
                          value={
                            selectedStaff.assignedClasses.length > 0
                              ? selectedStaff.assignedClasses.join(', ')
                              : 'Not assigned'
                          }
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={styles.infoGrid}>
                      <View style={styles.infoGridRow}>
                        <InfoCell
                          label="Department"
                          value={formatCategoryLabel(staffCat)}
                        />
                        <InfoCell
                          label="Work Attendance"
                          value={`${selectedStaff.workAttendancePct}%`}
                        />
                      </View>
                      <View style={styles.infoGridRow}>
                        <InfoCell
                          label="Role / Position"
                          value={
                            selectedStaff.roles.length > 0
                              ? selectedStaff.roles[0].replace(/_/g, ' ')
                              : selectedStaff.department
                          }
                        />
                        <InfoCell
                          label="Employment"
                          value={formatStatusLabel(selectedStaff.employmentType)}
                        />
                      </View>
                    </View>
                  )}

                  {/* Inline Role Assignment Picker */}
                  {showRolePicker ? (
                    <View style={[styles.inlineBox, { borderColor: colors.border }]}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Select leadership role:
                      </Text>
                      <View style={styles.filterRow}>
                        {ASSIGNABLE_ROLES.map((item) => (
                          <Pressable
                            key={item.value}
                            disabled={assigningRole}
                            onPress={() => void handleAssignRole(item.value)}
                            style={[
                              styles.filterChip,
                              {
                                backgroundColor: colors.primaryButtonBg,
                                borderColor: colors.primaryButtonBg,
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

                  {/* Inline Assigned Classes View (Teaching only) */}
                  {isTeaching && showClassesDetail ? (
                    <View style={[styles.inlineBox, { borderColor: colors.border }]}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Allocated Classes &amp; Subjects
                      </Text>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                        {selectedStaff.assignedClasses.length > 0
                          ? selectedStaff.assignedClasses.join(' · ')
                          : 'No classes allocated for the current term yet.'}
                      </Text>
                    </View>
                  ) : null}

                  {/* Quick Actions Row */}
                  {isDeputy ? (
                    <View style={styles.sheetActionsRow}>
                      <Pressable
                        onPress={() => {
                          const st = selectedStaff;
                          setSelectedStaff(null);
                          onDraftInAi(
                            `Draft a Relief Cover assignment notice for ${st.fullName} (${st.ecNumber}, ${st.department}) and save to Relief Rosters folder.`
                          );
                        }}
                        style={[
                          styles.sheetActionBtn,
                          {
                            backgroundColor: colors.primaryButtonBg,
                            borderColor: colors.primaryButtonBg,
                          },
                        ]}
                      >
                        <Ionicons name="swap-horizontal-outline" size={16} color={colors.primaryButtonText} />
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '600' },
                          ]}
                        >
                          Assign Relief
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setShowRolePicker(false);
                          setShowStaffStatusForm(false);
                          setShowClassesDetail((prev) => !prev);
                        }}
                        style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                      >
                        <Ionicons name="school-outline" size={16} color={colors.textPrimary} />
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                          Assign Classes
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          const st = selectedStaff;
                          setSelectedStaff(null);
                          onDraftInAi(
                            `Draft a department notice for ${st.fullName} (${st.ecNumber}, ${st.department}) and save to Department Memos folder.`
                          );
                        }}
                        style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                      >
                        <Ionicons name="mail-outline" size={16} color={colors.textPrimary} />
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                          Send Notice
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.sheetActionsRow}>
                      <Pressable
                        onPress={() => {
                          setShowClassesDetail(false);
                          setShowStaffStatusForm(false);
                          setShowRolePicker((prev) => !prev);
                        }}
                        style={[
                          styles.sheetActionBtn,
                          {
                            backgroundColor: colors.primaryButtonBg,
                            borderColor: colors.primaryButtonBg,
                          },
                        ]}
                      >
                        <Ionicons name="shield-checkmark-outline" size={16} color={colors.primaryButtonText} />
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '600' },
                          ]}
                        >
                          Assign Role
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          const st = selectedStaff;
                          setSelectedStaff(null);
                          onDraftInAi(
                            `Draft an official staff notice for ${st.fullName} (${st.ecNumber}, ${st.department}) and save to Staff folder.`
                          );
                        }}
                        style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                      >
                        <Ionicons name="mail-outline" size={16} color={colors.textPrimary} />
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                          Send Notice
                        </Text>
                      </Pressable>

                      {isTeaching ? (
                        <Pressable
                          onPress={() => {
                            setShowRolePicker(false);
                            setShowStaffStatusForm(false);
                            setShowClassesDetail((prev) => !prev);
                          }}
                          style={[styles.sheetActionBtn, { borderColor: colors.border }]}
                        >
                          <Ionicons name="school-outline" size={16} color={colors.textPrimary} />
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                            View Classes
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  )}

                  {/* Student Teacher Metadata if applicable */}
                  {selectedStaff.employmentType === 'STUDENT_TEACHER' ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Student Teacher
                      {selectedStaff.institution ? ` · ${selectedStaff.institution}` : ''}
                      {selectedStaff.mentorStaffName ? ` · Mentor: ${selectedStaff.mentorStaffName}` : ''}
                      {selectedStaff.endDate ? ` · Ends ${selectedStaff.endDate}` : ''}
                    </Text>
                  ) : null}

                  {/* Update Status / End Term Action (HEAD only) */}
                  {isHead ? (
                    <Pressable
                      onPress={() => {
                        setShowRolePicker(false);
                        setShowClassesDetail(false);
                        setShowStaffStatusForm((prev) => !prev);
                      }}
                      style={[styles.lifecycleToggleBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="calendar-outline" size={16} color={colors.activeTab} />
                      <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '700' }]}>
                        {selectedStaff.active && selectedStaff.status === 'ACTIVE'
                          ? 'Update Status / End Term'
                          : `Status: ${formatStatusLabel(selectedStaff.status)} · Change`}
                      </Text>
                    </Pressable>
                  ) : null}

                  {showStaffStatusForm ? (
                    <View style={[styles.inlineBox, { borderColor: colors.border }]}>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        Select reason (revokes login while preserving records):
                      </Text>
                      <View style={styles.filterRow}>
                        {STAFF_EXIT_STATUSES.map((opt) => {
                          const active = staffExitStatus === opt.value;
                          return (
                            <Pressable
                              key={opt.value}
                              onPress={() => setStaffExitStatus(opt.value)}
                              style={[
                                styles.filterChip,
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
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <TextInput
                        value={staffEndDate}
                        onChangeText={setStaffEndDate}
                        placeholder="Effective / End date (YYYY-MM-DD)"
                        placeholderTextColor={colors.textSecondary}
                        style={[
                          styles.modalInput,
                          {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                        ]}
                      />

                      {/* Class handover ONLY for Teaching staff */}
                      {isTeaching && activeHandoverCandidates.length > 0 ? (
                        <View style={{ gap: 4 }}>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            Optional class handover to (Teaching staff):
                          </Text>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.secondaryFilterRow}
                          >
                            {activeHandoverCandidates.map((cand) => {
                              const active = handoverToUserId === cand.userId;
                              return (
                                <Pressable
                                  key={cand.userId}
                                  onPress={() =>
                                    setHandoverToUserId(active ? undefined : cand.userId)
                                  }
                                  style={[
                                    styles.filterChip,
                                    {
                                      backgroundColor: active
                                        ? colors.primaryButtonBg
                                        : colors.background,
                                      borderColor: active ? colors.primaryButtonBg : colors.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      TYPOGRAPHY.caption,
                                      {
                                        color: active
                                          ? colors.primaryButtonText
                                          : colors.textPrimary,
                                      },
                                    ]}
                                  >
                                    {cand.fullName}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        </View>
                      ) : null}

                      <Pressable
                        disabled={savingStaffStatus}
                        onPress={() => void handleSaveStaffStatus()}
                        style={[
                          styles.sheetActionBtn,
                          {
                            backgroundColor: colors.primaryButtonBg,
                            borderColor: colors.primaryButtonBg,
                            opacity: savingStaffStatus ? 0.6 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            TYPOGRAPHY.caption,
                            { color: colors.primaryButtonText, fontWeight: '600' },
                          ]}
                        >
                          {savingStaffStatus ? 'Updating...' : 'Save Status Update'}
                        </Text>
                      </Pressable>

                      {!selectedStaff.active || selectedStaff.status !== 'ACTIVE' ? (
                        <Pressable
                          disabled={savingStaffStatus}
                          onPress={() => void handleSaveStaffStatus('ACTIVE')}
                          style={[styles.lifecycleToggleBtn, { borderColor: colors.border }]}
                        >
                          <Text style={[TYPOGRAPHY.caption, { color: colors.successText, fontWeight: '600' }]}>
                            Reactivate Staff Account
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </ScrollView>
              </View>
            );
          })() : null}
        </View>
      </Modal>

      <AddStudentModal
        visible={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        onCreated={handleCreated}
      />
      <AddStaffModal
        visible={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        onCreated={handleCreated}
      />
    </ScrollView>
  );
}

function AttendancePill({ present }: { present: boolean }) {
  const pillColor = present ? PROGRESS_HIGH_COLOR : PROGRESS_LOW_COLOR;
  return (
    <View
      style={[
        styles.statusPill,
        {
          backgroundColor: present ? 'rgba(22, 163, 74, 0.14)' : 'rgba(234, 88, 12, 0.14)',
        },
      ]}
    >
      <View style={[styles.pillDot, { backgroundColor: pillColor }]} />
      <Text style={[TYPOGRAPHY.caption, { color: pillColor, fontWeight: '700' }]}>
        {present ? 'Present' : 'Absent'}
      </Text>
    </View>
  );
}

function ArchivedStatusPill({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.statusPill, { backgroundColor: colors.pillBg }]}>
      <Text style={[TYPOGRAPHY.caption, { color: colors.pillText, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );
}

function InfoCell({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string;
  subtext?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.infoCell,
        { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}
        numberOfLines={2}
      >
        {value}
      </Text>
      {subtext ? (
        <Text style={[styles.microSubtext, { color: colors.textSecondary }]}>{subtext}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  secondaryFilterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  list: {
    gap: SPACING.sm,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  centerPopupCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    borderWidth: 1,
    borderRadius: 20,
    overflow: 'hidden',
  },
  popupScrollContent: {
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  infoGrid: {
    gap: SPACING.sm,
  },
  infoGridRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  infoCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 2,
  },
  microSubtext: {
    fontSize: 10,
    fontWeight: '500',
  },
  inlineBox: {
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  sheetActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  sheetActionBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  lifecycleToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: 13,
  },
  feeReminderBox: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
  },
});
