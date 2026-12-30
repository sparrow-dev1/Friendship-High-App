import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { academicsApi, headApi, studentsApi } from '../../api/endpoints';
import {
  SchoolClassResponse,
  StaffDirectoryItem,
  StaffEmploymentType,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { isHeadRole } from '../../auth/roleTabs';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

// ------------------------------------------------------------------ Shared Lightweight Dropdown

interface DropdownOption {
  value: string;
  label: string;
}

function SelectDropdown({
  label,
  value,
  placeholder,
  options,
  onSelect,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: DropdownOption[];
  onSelect: (val: string) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selectedLabel = options.find((o) => o.value === value)?.label ?? '';

  return (
    <View style={styles.section}>
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        style={[
          styles.dropdownTrigger,
          { backgroundColor: colors.inputBg, borderColor: colors.border },
        ]}
      >
        <Text
          style={[
            TYPOGRAPHY.body,
            { color: selectedLabel ? colors.textPrimary : colors.textSecondary, flex: 1 },
          ]}
          numberOfLines={1}
        >
          {selectedLabel || placeholder}
        </Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.textSecondary}
        />
      </Pressable>
      {open ? (
        <View
          style={[
            styles.dropdownMenu,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          <ScrollView style={styles.dropdownScroll} nestedScrollEnabled>
            {options.length === 0 ? (
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  styles.dropdownEmpty,
                  { color: colors.textSecondary },
                ]}
              >
                No options available
              </Text>
            ) : (
              options.map((opt) => {
                const active = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      onSelect(opt.value);
                      setOpen(false);
                    }}
                    style={[
                      styles.dropdownOption,
                      {
                        backgroundColor: active ? colors.pillBg : 'transparent',
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        {
                          color: colors.textPrimary,
                          fontWeight: active ? '700' : '400',
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ Add Student Modal

interface AddStudentModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (message: string) => void;
}

export function AddStudentModal({ visible, onClose, onCreated }: AddStudentModalProps) {
  const { colors } = useTheme();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [classes, setClasses] = useState<SchoolClassResponse[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(undefined);
  const [generatedStudentId, setGeneratedStudentId] = useState('');
  const [loadingNextId, setLoadingNextId] = useState(false);
  const [parentFirstName, setParentFirstName] = useState('');
  const [parentLastName, setParentLastName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [gender, setGender] = useState<'FEMALE' | 'MALE'>('FEMALE');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    void academicsApi
      .getClasses(true)
      .then((list) => {
        setClasses(list);
        if (list.length > 0 && selectedClassId === undefined) {
          setSelectedClassId(list[0].id);
        }
      })
      .catch(() => setClasses([]));
  }, [visible, selectedClassId]);

  // Immediately fetch class-sequential auto-ID when Class selection changes
  useEffect(() => {
    if (!visible || selectedClassId === undefined) {
      setGeneratedStudentId('');
      return;
    }
    let active = true;
    setLoadingNextId(true);
    studentsApi
      .getNextId(selectedClassId)
      .then((res) => {
        if (!active) return;
        setGeneratedStudentId(res.studentId);
      })
      .catch(() => {
        if (!active) return;
        setGeneratedStudentId('');
      })
      .finally(() => {
        if (active) setLoadingNextId(false);
      });
    return () => {
      active = false;
    };
  }, [visible, selectedClassId]);

  const classOptions = useMemo<DropdownOption[]>(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.displayName,
      })),
    [classes]
  );

  const handleSubmit = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      setError('Enter both Student First Name and Surname.');
      return;
    }
    if (!selectedClassId) {
      setError('Select an active Class to auto-generate the Student ID.');
      return;
    }
    if (!parentFirstName.trim() || !parentLastName.trim()) {
      setError('Parent/Guardian First Name and Surname are mandatory.');
      return;
    }
    const digits = parentPhone.replace(/\D/g, '');
    if (digits.length < 7) {
      setError('Enter a valid Parent/Guardian phone number (at least 7 digits).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await headApi.createStudent({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        classId: selectedClassId,
        studentId: generatedStudentId || undefined,
        gender,
        parentFirstName: parentFirstName.trim(),
        parentLastName: parentLastName.trim(),
        parentName: `${parentFirstName.trim()} ${parentLastName.trim()}`,
        parentPhone: parentPhone.trim(),
      });
      setFirstName('');
      setLastName('');
      setParentFirstName('');
      setParentLastName('');
      setParentPhone('');
      onCreated(`Added student ${created.fullName} (${created.studentCode}).`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add student.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <ScrollView
          contentContainerStyle={styles.modalScrollCenter}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Add New Student
              </Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {error ? <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{error}</Text> : null}

            {/* 1. First Name */}
            <TextInput
              value={firstName}
              onChangeText={setFirstName}
              placeholder="1. First Name *"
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

            {/* 2. Surname */}
            <TextInput
              value={lastName}
              onChangeText={setLastName}
              placeholder="2. Surname *"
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

            {/* 3. Class Dropdown */}
            <SelectDropdown
              label="3. Class *"
              value={selectedClassId !== undefined ? String(selectedClassId) : ''}
              placeholder={
                classes.length === 0
                  ? 'No active classes found — create one in Manage School'
                  : 'Select class'
              }
              options={classOptions}
              onSelect={(val) => setSelectedClassId(Number(val))}
            />

            {/* 4. Student ID (READ-ONLY, Auto-Generated) */}
            <View style={styles.section}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                4. Student ID (Auto-generated)
              </Text>
              <View
                style={[
                  styles.readOnlyIdBox,
                  {
                    backgroundColor: colors.background,
                    borderColor: generatedStudentId ? colors.primaryColor : colors.border,
                  },
                ]}
              >
                <Ionicons name="id-card-outline" size={16} color={colors.primaryColor} />
                <Text
                  style={[
                    TYPOGRAPHY.body,
                    {
                      color: generatedStudentId ? colors.textPrimary : colors.textSecondary,
                      fontWeight: '700',
                      letterSpacing: 0.6,
                      flex: 1,
                    },
                  ]}
                >
                  {loadingNextId
                    ? 'Generating ID...'
                    : generatedStudentId || 'Select a class above to generate ID'}
                </Text>
                <View style={[styles.lockBadge, { backgroundColor: colors.pillBg }]}>
                  <Text style={[styles.lockBadgeText, { color: colors.pillText }]}>AUTO</Text>
                </View>
              </View>
            </View>

            {/* 5. Parent/Guardian First Name (MANDATORY) */}
            <TextInput
              value={parentFirstName}
              onChangeText={setParentFirstName}
              placeholder="5. Parent / Guardian First Name *"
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

            {/* 6. Parent/Guardian Surname (MANDATORY) */}
            <TextInput
              value={parentLastName}
              onChangeText={setParentLastName}
              placeholder="6. Parent / Guardian Surname *"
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

            {/* 7. Parent Phone (Required / Validated) */}
            <TextInput
              value={parentPhone}
              onChangeText={setParentPhone}
              placeholder="7. Parent Phone * (e.g. 0771234567)"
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

            {/* Gender */}
            <View style={styles.row}>
              {(['FEMALE', 'MALE'] as const).map((g) => {
                const active = gender === g;
                return (
                  <Pressable
                    key={g}
                    onPress={() => setGender(g)}
                    style={[
                      styles.chip,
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
                      {g === 'FEMALE' ? 'Female' : 'Male'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.row}>
              <Pressable
                onPress={onClose}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={submitting}
                onPress={() => void handleSubmit()}
                style={[
                  styles.primaryBtn,
                  styles.flex,
                  { backgroundColor: colors.primaryButtonBg, opacity: submitting ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {submitting ? 'Adding...' : 'Add Student'}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ------------------------------------------------------------------ Add Staff Modal

interface AddStaffModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (message: string) => void;
}

const TITLE_OPTIONS: DropdownOption[] = [
  { value: 'Mr', label: 'Mr' },
  { value: 'Mrs', label: 'Mrs' },
  { value: 'Ms', label: 'Ms' },
  { value: 'Miss', label: 'Miss' },
  { value: 'Dr', label: 'Dr' },
  { value: 'Rev', label: 'Rev' },
  { value: 'Sgt', label: 'Sgt' },
  { value: 'Br', label: 'Br' },
  { value: 'Sr', label: 'Sr' },
];

const TEACHING_DEPARTMENT_OPTIONS: DropdownOption[] = [
  { value: 'Commercials', label: 'Commercials' },
  { value: 'Humanities', label: 'Humanities' },
  { value: 'Languages', label: 'Languages' },
  { value: 'Practicals 1', label: 'Practicals 1' },
  { value: 'Practicals 2', label: 'Practicals 2' },
  { value: 'Sciences', label: 'Sciences' },
  { value: 'Guidance & Counseling', label: 'Guidance & Counseling' },
  { value: 'Sports', label: 'Sports' },
];

const CONTRACT_DEPARTMENT_OPTIONS: DropdownOption[] = [
  ...TEACHING_DEPARTMENT_OPTIONS,
  { value: 'Administration', label: 'Administration' },
  { value: 'Non-Teaching', label: 'Non-Teaching' },
];

const NON_TEACHING_JOB_OPTIONS: DropdownOption[] = [
  { value: 'Guard', label: 'Security Guard' },
  { value: 'Groundsman', label: 'Groundsman' },
  { value: 'Handyman', label: 'Handyman' },
  { value: 'Cook', label: 'Cook' },
  { value: 'Cleaner', label: 'Cleaner' },
];

const EMPLOYMENT_TYPES: { value: StaffEmploymentType; label: string }[] = [
  { value: 'PERMANENT', label: 'Permanent' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'STUDENT_TEACHER', label: 'Student Teacher' },
];

export function AddStaffModal({ visible, onClose, onCreated }: AddStaffModalProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const actorIsHead = isHeadRole(user?.primaryRole);

  const [employmentType, setEmploymentType] = useState<StaffEmploymentType>('PERMANENT');
  const [title, setTitle] = useState('Mr');
  const [firstNames, setFirstNames] = useState('');
  const [surname, setSurname] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [department, setDepartment] = useState('Commercials');
  const [subject, setSubject] = useState('');
  const [nonTeachingJob, setNonTeachingJob] = useState('Guard');
  const [role, setRole] = useState('TEACHER');
  const [leadershipTitle, setLeadershipTitle] = useState<'SENIOR_MASTER' | 'SENIOR_WOMAN'>(
    'SENIOR_MASTER'
  );
  const [institution, setInstitution] = useState('');
  const [endDate, setEndDate] = useState('');
  const [mentorStaffId, setMentorStaffId] = useState('');
  const [directoryStaff, setDirectoryStaff] = useState<StaffDirectoryItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStudentTeacher = employmentType === 'STUDENT_TEACHER';

  const teachingRoleOptions = useMemo<DropdownOption[]>(() => {
    const base: DropdownOption[] = [
      { value: 'TEACHER', label: 'Teacher (TEACHER)' },
      { value: 'HOD', label: 'Head of Department (HOD)' },
      { value: 'SENIOR_TEACHER', label: 'Senior Teacher (SENIOR_TEACHER)' },
    ];
    if (actorIsHead) {
      base.push({ value: 'DEPUTY', label: 'Deputy Head (DEPUTY)' });
    }
    return base;
  }, [actorIsHead]);

  const adminRoleOptions = useMemo<DropdownOption[]>(() => {
    const base: DropdownOption[] = [
      { value: 'SENIOR_TEACHER', label: 'Senior Teacher' },
      { value: 'BURSAR', label: 'Accountant / Bursar' },
      { value: 'ACCOUNTS_CLERK', label: 'Accounts Clerk' },
      { value: 'RECEPTIONIST', label: 'Receptionist' },
    ];
    if (actorIsHead) {
      base.unshift({ value: 'DEPUTY', label: 'Deputy Head' });
    }
    return base;
  }, [actorIsHead]);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    void headApi
      .getDirectory()
      .then((dir) => setDirectoryStaff(dir.staff))
      .catch(() => {});
  }, [visible]);

  const isTeachingDepartment =
    department !== 'Administration' && department !== 'Non-Teaching';

  useEffect(() => {
    if (isStudentTeacher || employmentType === 'PERMANENT') {
      if (department === 'Administration' || department === 'Non-Teaching') {
        setDepartment('Commercials');
      }
      if (!teachingRoleOptions.some((o) => o.value === role)) {
        setRole('TEACHER');
      }
    } else if (department === 'Administration') {
      if (!adminRoleOptions.some((o) => o.value === role)) {
        setRole(actorIsHead ? 'DEPUTY' : 'SENIOR_TEACHER');
      }
    } else if (department === 'Non-Teaching') {
      setRole('RECEPTIONIST');
    } else if (!teachingRoleOptions.some((o) => o.value === role)) {
      setRole('TEACHER');
    }
  }, [department, employmentType, isStudentTeacher, actorIsHead, teachingRoleOptions, adminRoleOptions, role]);

  const mentorOptions = useMemo<DropdownOption[]>(() => {
    const teachingCandidates = directoryStaff.filter((s) => {
      if (!s.active || s.status !== 'ACTIVE') return false;
      if (s.employmentType === 'STUDENT_TEACHER') return false;
      const deptLower = (s.department || '').toLowerCase();
      if (deptLower === 'administration' || deptLower === 'non-teaching') return false;
      return s.roles.includes('TEACHER') || s.roles.includes('HOD');
    });

    const deptMatches = teachingCandidates.filter(
      (s) => s.department.toLowerCase() === department.toLowerCase()
    );
    const pool = deptMatches.length > 0 ? deptMatches : teachingCandidates;
    return pool.map((s) => ({
      value: String(s.userId),
      label: `${s.fullName} (${s.roles.includes('HOD') ? 'HOD' : 'Teacher'} · ${s.department})`,
    }));
  }, [directoryStaff, department]);

  const handleSubmit = async () => {
    if (!firstNames.trim() || !surname.trim()) {
      setError('Enter both First Name(s) and Surname.');
      return;
    }
    if (!phoneNumber.trim() || phoneNumber.replace(/\D/g, '').length < 7) {
      setError('Enter a valid Phone Number (used by the staff member to sign in).');
      return;
    }

    const fullName = `${title} ${firstNames.trim()} ${surname.trim()}`.trim();
    const resolvedSpec = isTeachingDepartment
      ? subject.trim() || undefined
      : department === 'Non-Teaching'
        ? nonTeachingJob
        : undefined;

    setSubmitting(true);
    setError(null);
    try {
      const created = await headApi.createStaff({
        fullName,
        phoneNumber: phoneNumber.trim(),
        department,
        specialization: resolvedSpec,
        role: isStudentTeacher ? 'TEACHER' : role,
        leadershipTitle: !isStudentTeacher && role === 'SENIOR_TEACHER' ? leadershipTitle : undefined,
        employmentType,
        institution: isStudentTeacher ? institution.trim() || undefined : undefined,
        endDate: endDate.trim() || undefined,
        mentorStaffId:
          isStudentTeacher && mentorStaffId ? Number(mentorStaffId) : undefined,
      });
      setFirstNames('');
      setSurname('');
      setPhoneNumber('');
      setSubject('');
      setInstitution('');
      setEndDate('');
      setMentorStaffId('');
      setEmploymentType('PERMANENT');
      setDepartment('Commercials');
      setRole('TEACHER');
      onCreated(
        `Added ${created.fullName} (${role}). Login Phone: ${created.phoneNumber || phoneNumber.trim()} · Initial Password: Password123!`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <ScrollView
          contentContainerStyle={styles.modalScrollCenter}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Add New Staff
              </Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {error ? <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{error}</Text> : null}

            {/* Employment Type Toggle */}
            <View style={styles.section}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Employment Type
              </Text>
              <View style={styles.rowWrap}>
                {EMPLOYMENT_TYPES.map((opt) => {
                  const active = employmentType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setEmploymentType(opt.value)}
                      style={[
                        styles.chip,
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
            </View>

            <SelectDropdown
              label="Title"
              value={title}
              placeholder="Select title"
              options={TITLE_OPTIONS}
              onSelect={setTitle}
            />

            <TextInput
              value={firstNames}
              onChangeText={setFirstNames}
              placeholder="First name(s)"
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
              value={surname}
              onChangeText={setSurname}
              placeholder="Surname"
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
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              placeholder="Phone Number (e.g. 0771234567)"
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

            <SelectDropdown
              label="Department"
              value={department}
              placeholder="Select department"
              options={
                employmentType === 'CONTRACT'
                  ? CONTRACT_DEPARTMENT_OPTIONS
                  : TEACHING_DEPARTMENT_OPTIONS
              }
              onSelect={setDepartment}
            />

            {isTeachingDepartment ? (
              <>
                <TextInput
                  value={subject}
                  onChangeText={setSubject}
                  placeholder="Subject (e.g. Mathematics, Physics, History)"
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
                {!isStudentTeacher ? (
                  <SelectDropdown
                    label="Staff Role"
                    value={role}
                    placeholder="Select role"
                    options={teachingRoleOptions}
                    onSelect={setRole}
                  />
                ) : null}
              </>
            ) : department === 'Administration' ? (
              <SelectDropdown
                label="Administration Role"
                value={role}
                placeholder="Select role"
                options={adminRoleOptions}
                onSelect={setRole}
              />
            ) : (
              <SelectDropdown
                label="Non-Teaching Role"
                value={nonTeachingJob}
                placeholder="Select job title"
                options={NON_TEACHING_JOB_OPTIONS}
                onSelect={setNonTeachingJob}
              />
            )}

            {!isStudentTeacher && role === 'SENIOR_TEACHER' ? (
              <View style={styles.section}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Display Title
                </Text>
                <View style={styles.row}>
                  {(
                    [
                      { value: 'SENIOR_MASTER', label: 'Senior Master' },
                      { value: 'SENIOR_WOMAN', label: 'Senior Woman' },
                    ] as const
                  ).map((opt) => {
                    const active = leadershipTitle === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setLeadershipTitle(opt.value)}
                        style={[
                          styles.chip,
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
              </View>
            ) : null}

            {isStudentTeacher ? (
              <>
                <TextInput
                  value={institution}
                  onChangeText={setInstitution}
                  placeholder="University / College (e.g. UZ, MSU, Hillside)"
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
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="Attachment End Date (YYYY-MM-DD)"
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
                <SelectDropdown
                  label="Mentor Teacher (Teacher / HOD)"
                  value={mentorStaffId}
                  placeholder="Select mentor teacher"
                  options={mentorOptions}
                  onSelect={setMentorStaffId}
                />
              </>
            ) : null}

            <View style={styles.row}>
              <Pressable
                onPress={onClose}
                style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={submitting}
                onPress={() => void handleSubmit()}
                style={[
                  styles.primaryBtn,
                  styles.flex,
                  { backgroundColor: colors.primaryButtonBg, opacity: submitting ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {submitting ? 'Adding...' : 'Add Staff'}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  sheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
  },
  section: {
    gap: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  readOnlyIdBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  lockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  lockBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.sm,
  },
  dropdownMenu: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  dropdownScroll: {
    maxHeight: 160,
  },
  dropdownOption: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dropdownEmpty: {
    padding: SPACING.md,
  },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  primaryBtn: {
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
  },
  secondaryBtn: {
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
});
