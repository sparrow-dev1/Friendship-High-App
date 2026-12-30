import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { authApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { ErrorBanner } from '../components/ErrorBanner';
import { getApiBaseUrl } from '../config';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

export function LoginScreen() {
  const { colors } = useTheme();
  const { login } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin-managed password reset request modal state
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetInfo, setResetInfo] = useState<string | null>(null);

  const openResetModal = () => {
    setResetIdentifier(username.trim());
    setResetNote('');
    setResetError(null);
    setResetInfo(null);
    setResetModalVisible(true);
  };

  const handleRequestReset = async () => {
    if (!resetIdentifier.trim()) {
      setResetError('Enter your phone number (or username).');
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      const res = await authApi.forgotPassword(
        resetIdentifier.trim(),
        resetNote.trim() || undefined
      );
      setResetInfo(res.message);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to send password reset request.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!username.trim() || !password) {
      setError('Enter both phone number and password.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              FRIENDSHIP HIGH SCHOOL
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Sign In</Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              Sign in with your phone number and password (or Parent PIN).
            </Text>
          </View>

          {error ? <ErrorBanner message={error} /> : null}

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.field}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Phone Number (or Username)
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="e.g. 0771234567"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!submitting}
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

            <View style={styles.field}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Password</Text>
              <View
                style={[
                  styles.passwordContainer,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!submitting}
                  onSubmitEditing={() => void handleSubmit()}
                  style={[styles.passwordInput, { color: colors.textPrimary }]}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={() => void handleSubmit()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: colors.primaryButtonBg,
                  opacity: submitting || pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.primaryButtonText }]}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </Text>
            </Pressable>

            <Pressable onPress={openResetModal} style={styles.forgotLink}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                Forgot password?
              </Text>
            </Pressable>
          </View>

          <Text style={[TYPOGRAPHY.caption, styles.footerNote, { color: colors.textSecondary }]}>
            API: {getApiBaseUrl()}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ADMIN-MANAGED PASSWORD RESET REQUEST MODAL */}
      <Modal
        visible={resetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setResetModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setResetModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Request Password Reset
              </Text>
              <Pressable onPress={() => setResetModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Enter your phone number below. Your request will be sent to the System Administrator, who will reset your password for you.
            </Text>

            {resetError ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{resetError}</Text>
            ) : null}
            {resetInfo ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{resetInfo}</Text>
            ) : null}

            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Phone Number (or Username)
            </Text>
            <TextInput
              value={resetIdentifier}
              onChangeText={setResetIdentifier}
              placeholder="e.g. 0771234567"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              editable={!resetBusy && !resetInfo}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />

            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Note for Admin (optional)
            </Text>
            <TextInput
              value={resetNote}
              onChangeText={setResetNote}
              placeholder="e.g. Locked out on new phone"
              placeholderTextColor={colors.textSecondary}
              editable={!resetBusy && !resetInfo}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />

            {resetInfo ? (
              <Pressable
                onPress={() => setResetModalVisible(false)}
                style={[styles.button, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  Done
                </Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={resetBusy}
                onPress={() => void handleRequestReset()}
                style={[
                  styles.button,
                  { backgroundColor: colors.primaryButtonBg, opacity: resetBusy ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {resetBusy ? 'Sending request...' : 'Send Reset Request to Admin'}
                </Text>
              </Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.lg,
  },
  header: {
    gap: SPACING.xs,
  },
  eyebrow: {
    letterSpacing: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  field: {
    gap: SPACING.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: 15,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: 15,
  },
  eyeButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    marginTop: SPACING.xs,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md + 2,
    alignItems: 'center',
  },
  footerNote: {
    textAlign: 'center',
  },
  forgotLink: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
