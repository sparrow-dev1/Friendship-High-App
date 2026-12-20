import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { aiApi } from '../../api/endpoints';
import { EnrolmentFormOcrResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

/**
 * Receptionist Enrolment Form OCR screen.
 * Human-in-the-loop preview ONLY — never auto-commits student registration.
 * Strictly isolated: no fees, BEAM, or marks data is ever rendered here.
 */
export function EnrolOcrScreen() {
  const { colors } = useTheme();

  const [draft, setDraft] = useState<EnrolmentFormOcrResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraDenied, setCameraDenied] = useState(false);

  const runOcr = async (asset: ImagePicker.ImagePickerAsset) => {
    setError(null);
    setLoading(true);
    try {
      const response = await aiApi.extractEnrolmentForm({
        uri: asset.uri,
        name: asset.fileName ?? 'enrolment-form.jpg',
        type: asset.mimeType ?? 'image/jpeg',
      });
      setDraft(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract enrolment form.');
    } finally {
      setLoading(false);
    }
  };

  const handleCaptureCamera = async () => {
    setError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setCameraDenied(true);
      return;
    }
    setCameraDenied(false);

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      await runOcr(result.assets[0]);
    }
  };

  const handlePickGallery = async () => {
    setError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to upload an enrolment form image.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      await runOcr(result.assets[0]);
    }
  };

  const fields: Array<[string, string | null]> = draft
    ? [
        ['First Name', draft.firstName],
        ['Last Name', draft.lastName],
        ['Date of Birth', draft.dateOfBirth],
        ['Gender', draft.gender],
        ['Address', draft.address],
        ['Guardian Name', [draft.guardianFirstName, draft.guardianLastName].filter(Boolean).join(' ') || null],
        ['Guardian Phone', draft.guardianPhonePrimary],
        ['Relationship', draft.guardianRelationship],
        ['Previous School', draft.previousSchool],
        ['Stream Hint', draft.streamHint],
        ['Notes', draft.notes],
      ]
    : [];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Enrolment OCR</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Scan or upload a paper enrolment form to extract a reviewable draft.
        </Text>
      </View>

      {cameraDenied ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.warningBg, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.warningText }]}>
            Camera access needed
          </Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.warningText }]}>
            Camera access lets you photograph paper enrolment forms directly. You can enable it in
            Settings or upload a photo instead.
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                Allow in Settings
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handlePickGallery()}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Upload a photo instead
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={() => setError(null)} /> : null}

      <View style={styles.row}>
        <Pressable
          disabled={loading}
          onPress={() => void handleCaptureCamera()}
          style={[
            styles.primaryBtn,
            styles.flexBtn,
            { backgroundColor: colors.primaryButtonBg, opacity: loading ? 0.6 : 1 },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
            Scan With Camera
          </Text>
        </Pressable>
        <Pressable
          disabled={loading}
          onPress={() => void handlePickGallery()}
          style={[
            styles.secondaryBtn,
            styles.flexBtn,
            { borderColor: colors.border, opacity: loading ? 0.6 : 1 },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Upload Photo</Text>
        </Pressable>
      </View>

      {loading ? <SkeletonCard height={220} /> : null}

      {!loading && !draft ? (
        <EmptyState
          icon="scan-outline"
          title="No enrolment draft yet"
          description="Capture or upload a clear photo of a student enrolment form to preview extracted fields."
          actionLabel="Upload Photo"
          onAction={() => void handlePickGallery()}
        />
      ) : null}

      {!loading && draft ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.draftHeader}>
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Extracted Draft (Preview Only)
            </Text>
            <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>
                Human Review Required
              </Text>
            </View>
          </View>

          {draft.warning ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.warningText }]}>
              {draft.warning}
            </Text>
          ) : null}

          {fields.map(([label, value]) => (
            <View key={label} style={[styles.fieldRow, { borderBottomColor: colors.border }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                {value && value.trim().length > 0 ? value : '—'}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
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
  header: {
    gap: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  flexBtn: {
    flex: 1,
    alignItems: 'center',
  },
  primaryBtn: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  draftHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  fieldRow: {
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
});
