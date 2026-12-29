import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminApi } from '../../api/endpoints';
import { RegisterSchoolResponse, SchoolType } from '../../api/types';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface RegisterSchoolModalProps {
  visible: boolean;
  onClose: () => void;
  onRegistered: (result: RegisterSchoolResponse) => void;
}

async function copyOrShareText(text: string): Promise<'copied' | 'shared'> {
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.writeText
  ) {
    await navigator.clipboard.writeText(text);
    return 'copied';
  }
  await Share.share({ message: text });
  return 'shared';
}

export function RegisterSchoolModal({
  visible,
  onClose,
  onRegistered,
}: RegisterSchoolModalProps) {
  const { colors } = useTheme();

  // School Identity
  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [schoolType, setSchoolType] = useState<SchoolType>('HIGH_SCHOOL');
  const [location, setLocation] = useState('');
  const [initialStatus, setInitialStatus] = useState<'ACTIVE' | 'TRIAL'>('ACTIVE');

  // Head Details
  const [headFullName, setHeadFullName] = useState('');
  const [headEmail, setHeadEmail] = useState('');
  const [headPhone, setHeadPhone] = useState('');
  const [headStaffId, setHeadStaffId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<RegisterSchoolResponse | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setRegistrationNumber('');
    setSchoolType('HIGH_SCHOOL');
    setLocation('');
    setInitialStatus('ACTIVE');
    setHeadFullName('');
    setHeadEmail('');
    setHeadPhone('');
    setHeadStaffId('');
    setError(null);
    setCreatedResult(null);
    setCopyFeedback(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Enter the school name.');
      return;
    }
    if (!registrationNumber.trim()) {
      setError('Enter the school registration number.');
      return;
    }
    if (!headFullName.trim()) {
      setError("Enter the School Head's full name.");
      return;
    }
    if (!headPhone.trim()) {
      setError("Enter the School Head's phone number.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await adminApi.registerSchool({
        name: name.trim(),
        registrationNumber: registrationNumber.trim(),
        schoolType,
        location: location.trim() || undefined,
        status: initialStatus,
        headFullName: headFullName.trim(),
        headEmail: headEmail.trim() || undefined,
        headPhone: headPhone.trim(),
        headStaffId: headStaffId.trim() || undefined,
      });
      setCreatedResult(result);
      onRegistered(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register school.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdResult) return;
    const { school, headCredentials } = createdResult;
    const text = [
      `${school.name} (${school.registrationNumber ?? ''}) — School Head Activation`,
      `Head: ${headCredentials.fullName} (${headCredentials.staffId})`,
      `Phone Login: ${headCredentials.phoneNumber ?? headCredentials.username}`,
      `Username: ${headCredentials.username}`,
      `Temporary Password: ${headCredentials.temporaryPassword}`,
    ].join('\n');

    try {
      const mode = await copyOrShareText(text);
      setCopyFeedback(
        mode === 'copied'
          ? 'Activation credentials copied to clipboard.'
          : 'Activation credentials ready to send.'
      );
    } catch {
      setCopyFeedback('Select and copy the temporary password shown above.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, fontSize: 17 }]}>
              {createdResult ? 'School Provisioned' : 'Register New School'}
            </Text>
            <Pressable onPress={handleClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          {createdResult ? (
            <ScrollView contentContainerStyle={styles.formStack}>
              <View
                style={[
                  styles.successBox,
                  { backgroundColor: colors.successBg, borderColor: colors.border },
                ]}
              >
                <View style={styles.rowCenter}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.successText} />
                  <Text
                    style={[
                      TYPOGRAPHY.body,
                      { color: colors.successText, fontWeight: '700', flex: 1 },
                    ]}
                  >
                    {createdResult.school.name} is live ({createdResult.school.status})
                  </Text>
                </View>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Share these first-time Head activation credentials with{' '}
                  {createdResult.headCredentials.fullName}:
                </Text>
              </View>

              <View
                style={[
                  styles.credsCard,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <CredRow
                  label="School"
                  value={`${createdResult.school.name} (${createdResult.school.registrationNumber ?? '—'})`}
                  colors={colors}
                />
                <CredRow
                  label="Head Name"
                  value={createdResult.headCredentials.fullName}
                  colors={colors}
                />
                <CredRow
                  label="Staff ID"
                  value={createdResult.headCredentials.staffId}
                  colors={colors}
                />
                <CredRow
                  label="Phone Login"
                  value={createdResult.headCredentials.phoneNumber ?? '—'}
                  colors={colors}
                />
                <CredRow
                  label="Username"
                  value={createdResult.headCredentials.username}
                  colors={colors}
                />
                <View style={[styles.passwordHighlight, { borderColor: '#DC2626' }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    TEMPORARY ACTIVATION PASSWORD
                  </Text>
                  <Text selectable style={styles.passwordValue}>
                    {createdResult.headCredentials.temporaryPassword}
                  </Text>
                </View>
              </View>

              {copyFeedback ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                  {copyFeedback}
                </Text>
              ) : null}

              <Pressable
                onPress={() => void handleCopyCredentials()}
                style={({ pressed }) => [
                  styles.redButton,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Ionicons name="copy-outline" size={17} color="#FFFFFF" />
                <Text style={[TYPOGRAPHY.caption, styles.redButtonText]}>
                  {Platform.OS === 'web' ? 'Copy Activation Credentials' : 'Copy / Share Credentials'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleClose}
                style={[
                  styles.outlineButton,
                  { borderColor: colors.border, backgroundColor: colors.background },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                  Done
                </Text>
              </Pressable>
            </ScrollView>
          ) : (
            <ScrollView
              contentContainerStyle={styles.formStack}
              keyboardShouldPersistTaps="handled"
            >
              {error ? (
                <View
                  style={[
                    styles.errorBox,
                    { backgroundColor: colors.errorBg, borderColor: colors.error },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{error}</Text>
                </View>
              ) : null}

              {/* SECTION 1: SCHOOL IDENTITY */}
              <Text style={[TYPOGRAPHY.caption, styles.sectionHeader, { color: colors.textSecondary }]}>
                SCHOOL IDENTITY
              </Text>

              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="School Name (e.g. Tushakunda High School)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={registrationNumber}
                onChangeText={setRegistrationNumber}
                placeholder="Registration Number (e.g. THS-ZW-002)"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="characters"
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <View style={styles.segmentRow}>
                {(
                  [
                    { key: 'HIGH_SCHOOL', label: 'High School' },
                    { key: 'PRIMARY', label: 'Primary School' },
                  ] as const
                ).map((item) => {
                  const active = schoolType === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setSchoolType(item.key)}
                      style={[
                        styles.segmentPill,
                        {
                          backgroundColor: active ? '#DC2626' : colors.background,
                          borderColor: active ? '#DC2626' : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: active ? '#FFFFFF' : colors.textPrimary, fontWeight: '700' },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="Location / Province / Address (e.g. Bulawayo)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              {/* SECTION 2: HEAD DETAILS */}
              <Text style={[TYPOGRAPHY.caption, styles.sectionHeader, { color: colors.textSecondary }]}>
                INITIAL SCHOOL HEAD ACCOUNT
              </Text>

              <TextInput
                value={headFullName}
                onChangeText={setHeadFullName}
                placeholder="Head Full Name (e.g. Mr. Tendai Moyo)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={headPhone}
                onChangeText={setHeadPhone}
                placeholder="Head Phone Number (e.g. 0772123456)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="phone-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={headEmail}
                onChangeText={setHeadEmail}
                placeholder="Head Email (optional, e.g. head@tushakunda.ac.zw)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={headStaffId}
                onChangeText={setHeadStaffId}
                placeholder="Head Staff ID (optional, auto-generated if blank)"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="characters"
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              {/* SECTION 3: INITIAL STATUS */}
              <Text style={[TYPOGRAPHY.caption, styles.sectionHeader, { color: colors.textSecondary }]}>
                INITIAL TENANT STATUS
              </Text>
              <View style={styles.segmentRow}>
                {(
                  [
                    { key: 'ACTIVE', label: 'Active' },
                    { key: 'TRIAL', label: 'Trial' },
                  ] as const
                ).map((st) => {
                  const active = initialStatus === st.key;
                  return (
                    <Pressable
                      key={st.key}
                      onPress={() => setInitialStatus(st.key)}
                      style={[
                        styles.segmentPill,
                        {
                          backgroundColor: active ? '#DC2626' : colors.background,
                          borderColor: active ? '#DC2626' : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: active ? '#FFFFFF' : colors.textPrimary, fontWeight: '700' },
                        ]}
                      >
                        {st.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                disabled={submitting}
                onPress={() => void handleSubmit()}
                style={({ pressed }) => [
                  styles.redButton,
                  { opacity: submitting || pressed ? 0.75 : 1, marginTop: SPACING.xs },
                ]}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={[TYPOGRAPHY.caption, styles.redButtonText]}>
                  {submitting ? 'Provisioning School...' : 'Register School & Provision Head'}
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CredRow({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: { textPrimary: string; textSecondary: string };
}) {
  return (
    <View style={styles.credRow}>
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        selectable
        style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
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
    gap: SPACING.xs,
  },
  formStack: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  sectionHeader: {
    letterSpacing: 0.7,
    fontWeight: '700',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 3,
    fontSize: 14,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  segmentPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  redButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  outlineButton: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: SPACING.sm + 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  successBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  credsCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  credRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  passwordHighlight: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  passwordValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.8,
  },
});

