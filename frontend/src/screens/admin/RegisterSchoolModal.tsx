import React, { useEffect, useState } from 'react';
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
import * as Location from 'expo-location';
import { adminApi } from '../../api/endpoints';
import { RegisterSchoolResponse, SchoolType } from '../../api/types';
import { useTheme } from '../../theme/ThemeContext';
import {
  DEFAULT_PRIMARY_COLOR,
  isValidHexColor,
  normalizeHexColor,
  RADII,
  SCHOOL_THEME_PRESETS,
  SPACING,
  TYPOGRAPHY,
} from '../../theme/tokens';
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  loadPlatformDefaults,
} from '../../utils/platformDefaults';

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
  const [initials, setInitials] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [schoolType, setSchoolType] = useState<SchoolType>('HIGH_SCHOOL');
  const [location, setLocation] = useState('');
  const [initialStatus, setInitialStatus] = useState<'ACTIVE' | 'TRIAL'>('ACTIVE');

  // Location & Geofence
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [radiusInput, setRadiusInput] = useState(String(DEFAULT_GEOFENCE_RADIUS_METERS));
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  // School Theme Color
  const [primaryColorInput, setPrimaryColorInput] = useState(DEFAULT_PRIMARY_COLOR);
  const [platformDefaultRadius, setPlatformDefaultRadius] = useState(
    DEFAULT_GEOFENCE_RADIUS_METERS
  );
  const [platformDefaultColor, setPlatformDefaultColor] = useState(DEFAULT_PRIMARY_COLOR);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    loadPlatformDefaults().then((defaults) => {
      if (!active) return;
      setPlatformDefaultRadius(defaults.defaultGeofenceRadiusMeters);
      setPlatformDefaultColor(defaults.defaultPrimaryColor);
      setRadiusInput(String(defaults.defaultGeofenceRadiusMeters));
      setPrimaryColorInput(defaults.defaultPrimaryColor);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  // Head Details
  const [headFullName, setHeadFullName] = useState('');
  const [headEmail, setHeadEmail] = useState('');
  const [headPhone, setHeadPhone] = useState('');
  const [headStaffId, setHeadStaffId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<RegisterSchoolResponse | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const previewColor = isValidHexColor(primaryColorInput)
    ? normalizeHexColor(primaryColorInput)
    : DEFAULT_PRIMARY_COLOR;

  const resetForm = () => {
    setName('');
    setInitials('');
    setRegistrationNumber('');
    setSchoolType('HIGH_SCHOOL');
    setLocation('');
    setInitialStatus('ACTIVE');
    setLatitudeInput('');
    setLongitudeInput('');
    setRadiusInput(String(platformDefaultRadius));
    setGpsFeedback(null);
    setPrimaryColorInput(platformDefaultColor);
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

  const handleCaptureCurrentGps = async () => {
    setError(null);
    setGpsFeedback(null);
    setLocatingGps(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setError('Location permission denied. Enter latitude and longitude manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLatitudeInput(pos.coords.latitude.toFixed(6));
      setLongitudeInput(pos.coords.longitude.toFixed(6));
      setGpsFeedback(
        `Captured GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch current GPS location. Enter coordinates manually.'
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Enter the school name.');
      return;
    }
    const cleanedInitials = initials.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanedInitials.length < 2 || cleanedInitials.length > 10) {
      setError('Enter School Initials (2–10 letters/digits, e.g. FHS, TUS, MZP).');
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

    const latRaw = latitudeInput.trim();
    const lngRaw = longitudeInput.trim();
    let parsedLat: number | undefined;
    let parsedLng: number | undefined;

    if (latRaw.length > 0 || lngRaw.length > 0) {
      if (latRaw.length === 0 || lngRaw.length === 0) {
        setError('Enter both Latitude and Longitude, or leave both blank.');
        return;
      }
      parsedLat = Number(latRaw);
      parsedLng = Number(lngRaw);
      if (
        !Number.isFinite(parsedLat) ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        !Number.isFinite(parsedLng) ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        setError('Enter valid GPS coordinates (Latitude -90..90, Longitude -180..180).');
        return;
      }
    }

    const parsedRadius = Number(radiusInput.trim() || '150');
    if (!Number.isFinite(parsedRadius) || parsedRadius < 10 || parsedRadius > 10000) {
      setError('Attendance geofence radius must be between 10 and 10,000 meters.');
      return;
    }

    if (!isValidHexColor(primaryColorInput)) {
      setError('Enter a valid 6-digit hex theme color (e.g. #1D4ED8).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await adminApi.registerSchool({
        name: name.trim(),
        initials: cleanedInitials,
        registrationNumber: registrationNumber.trim(),
        schoolType,
        location: location.trim() || undefined,
        latitude: parsedLat,
        longitude: parsedLng,
        geofenceRadiusMeters: Math.round(parsedRadius),
        primaryColor: normalizeHexColor(primaryColorInput),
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
                  label="Theme & Geofence"
                  value={`${createdResult.school.primaryColor ?? DEFAULT_PRIMARY_COLOR} · ${createdResult.school.geofenceRadiusMeters ?? 150}m radius`}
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
                <View
                  style={[
                    styles.passwordHighlight,
                    { borderColor: createdResult.school.primaryColor ?? colors.primaryColor },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    TEMPORARY ACTIVATION PASSWORD
                  </Text>
                  <Text
                    selectable
                    style={[
                      styles.passwordValue,
                      { color: createdResult.school.primaryColor ?? colors.primaryColor },
                    ]}
                  >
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
                  styles.primaryButton,
                  {
                    backgroundColor: createdResult.school.primaryColor ?? colors.primaryButtonBg,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="copy-outline" size={17} color="#FFFFFF" />
                <Text style={[TYPOGRAPHY.caption, styles.primaryButtonText]}>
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
                value={initials}
                onChangeText={(text) =>
                  setInitials(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
                }
                placeholder="School Initials for Student IDs (e.g. FHS, TUS, MZP)"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="characters"
                maxLength={10}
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
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          {
                            color: active ? colors.primaryButtonText : colors.textPrimary,
                            fontWeight: '700',
                          },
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

              {/* SECTION 2: LOCATION & GEOFENCE */}
              <View style={styles.rowBetween}>
                <Text
                  style={[TYPOGRAPHY.caption, styles.sectionHeader, { color: colors.textSecondary }]}
                >
                  LOCATION &amp; ATTENDANCE GEOFENCE
                </Text>
                <Pressable
                  disabled={locatingGps}
                  onPress={() => void handleCaptureCurrentGps()}
                  style={[
                    styles.gpsChip,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.primaryColor,
                      opacity: locatingGps ? 0.6 : 1,
                    },
                  ]}
                >
                  <Ionicons name="navigate-outline" size={13} color={colors.primaryColor} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.primaryColor, fontWeight: '700' },
                    ]}
                  >
                    {locatingGps ? 'Locating...' : 'Use Current GPS Location'}
                  </Text>
                </Pressable>
              </View>

              {gpsFeedback ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                  {gpsFeedback}
                </Text>
              ) : null}

              <View style={styles.segmentRow}>
                <TextInput
                  value={latitudeInput}
                  onChangeText={setLatitudeInput}
                  placeholder="Latitude (e.g. -17.8292)"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="numbers-and-punctuation"
                  style={[
                    styles.input,
                    styles.flex,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
                <TextInput
                  value={longitudeInput}
                  onChangeText={setLongitudeInput}
                  placeholder="Longitude (e.g. 31.0522)"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="numbers-and-punctuation"
                  style={[
                    styles.input,
                    styles.flex,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
              </View>

              <TextInput
                value={radiusInput}
                onChangeText={setRadiusInput}
                placeholder="Attendance Radius in meters (default 150)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              {/* SECTION 3: SCHOOL THEME COLOR */}
              <Text style={[TYPOGRAPHY.caption, styles.sectionHeader, { color: colors.textSecondary }]}>
                SCHOOL THEME COLOR
              </Text>

              <View style={styles.swatchesRow}>
                {SCHOOL_THEME_PRESETS.map((preset) => {
                  const selected =
                    normalizeHexColor(primaryColorInput) === preset.hex &&
                    isValidHexColor(primaryColorInput);
                  return (
                    <Pressable
                      key={preset.hex}
                      onPress={() => setPrimaryColorInput(preset.hex)}
                      accessibilityLabel={`${preset.label} theme ${preset.hex}`}
                      style={[
                        styles.swatchItem,
                        {
                          borderColor: selected ? colors.textPrimary : colors.border,
                          backgroundColor: colors.background,
                        },
                      ]}
                    >
                      <View style={[styles.swatchCircle, { backgroundColor: preset.hex }]}>
                        {selected ? (
                          <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                        ) : null}
                      </View>
                      <Text style={[styles.swatchLabel, { color: colors.textPrimary }]}>
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.previewRow}>
                <TextInput
                  value={primaryColorInput}
                  onChangeText={setPrimaryColorInput}
                  placeholder="#DC2626"
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="characters"
                  maxLength={7}
                  style={[
                    styles.input,
                    styles.hexInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: isValidHexColor(primaryColorInput)
                        ? colors.border
                        : colors.error,
                      color: colors.textPrimary,
                    },
                  ]}
                />
                <View style={[styles.livePreviewBtn, { backgroundColor: previewColor }]}>
                  <Ionicons name="color-palette-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.livePreviewText}>Live Brand Preview</Text>
                </View>
              </View>

              {/* SECTION 4: HEAD DETAILS */}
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

              {/* SECTION 5: INITIAL STATUS */}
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
                          backgroundColor: active ? colors.primaryButtonBg : colors.background,
                          borderColor: active ? colors.primaryButtonBg : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          {
                            color: active ? colors.primaryButtonText : colors.textPrimary,
                            fontWeight: '700',
                          },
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
                  styles.primaryButton,
                  {
                    backgroundColor: previewColor,
                    opacity: submitting || pressed ? 0.75 : 1,
                    marginTop: SPACING.xs,
                  },
                ]}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={[TYPOGRAPHY.caption, styles.primaryButtonText]}>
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
    maxWidth: 540,
    maxHeight: '92%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  flex: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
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
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  swatchesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  swatchCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  hexInput: {
    width: 118,
    fontWeight: '700',
  },
  livePreviewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.md,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.sm,
  },
  livePreviewText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  primaryButtonText: {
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
    letterSpacing: 0.8,
  },
});
