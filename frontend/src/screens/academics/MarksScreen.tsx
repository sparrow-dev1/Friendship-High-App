import React, { useState } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import { academicsApi, aiApi, marksApi } from '../../api/endpoints';
import {
  AssessmentResponse,
  DraftReportCommentResponse,
  EnrollmentResponse,
  MarkSheetOcrResponse,
  SchoolClassResponse,
  StudentMarkResponse,
} from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

/**
 * Teacher Marks Screen:
 * - List assessments & view/submit marks
 * - Mark-sheet OCR preview (human-in-the-loop only)
 * - AI report comment drafting (defaults to ENCOURAGING_AND_CONSTRUCTIVE tone)
 * Strictly NO finance/fee data.
 */
export function MarksScreen() {
  const { colors } = useTheme();

  const [selectedAssessment, setSelectedAssessment] = useState<AssessmentResponse | null>(null);
  const [marks, setMarks] = useState<StudentMarkResponse[]>([]);
  const [marksLoading, setMarksLoading] = useState(false);

  const [enrollmentIdInput, setEnrollmentIdInput] = useState('');
  const [rawScoreInput, setRawScoreInput] = useState('');
  const [savingMark, setSavingMark] = useState(false);

  const [selectedCommentClass, setSelectedCommentClass] = useState<SchoolClassResponse | null>(
    null
  );
  const [classEnrollments, setClassEnrollments] = useState<EnrollmentResponse[]>([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);
  const [selectedEnrollment, setSelectedEnrollment] = useState<EnrollmentResponse | null>(null);
  const [studentModalVisible, setStudentModalVisible] = useState(false);
  const [commentDraft, setCommentDraft] = useState<DraftReportCommentResponse | null>(null);
  const [draftingComment, setDraftingComment] = useState(false);

  const [ocrDraft, setOcrDraft] = useState<MarkSheetOcrResponse | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: assessments, loading, refreshing, error, isOffline, refresh } = useApi(
    () => marksApi.listAssessments(),
    []
  );

  const {
    data: commentMeta,
    loading: loadingClasses,
    refresh: refreshClasses,
  } = useApi(async () => {
    const [terms, classes] = await Promise.all([
      academicsApi.getTerms(),
      academicsApi.getClasses(true),
    ]);
    const term = terms.find((t) => t.current) ?? terms[0] ?? null;
    return { term, classes };
  }, []);

  const handleRefreshAll = async () => {
    await Promise.all([refresh(), refreshClasses()]);
  };

  const handleSelectCommentClass = async (cls: SchoolClassResponse) => {
    setSelectedCommentClass(cls);
    setSelectedEnrollment(null);
    setCommentDraft(null);
    setActionError(null);
    setLoadingEnrollments(true);
    try {
      const enrollments = await academicsApi.getEnrollments(commentMeta?.term?.id, cls.id);
      setClassEnrollments(enrollments);
    } catch (err) {
      setClassEnrollments([]);
      setActionError(err instanceof Error ? err.message : 'Unable to load students for class.');
    } finally {
      setLoadingEnrollments(false);
    }
  };

  const selectAssessment = async (assessment: AssessmentResponse) => {
    setSelectedAssessment(assessment);
    setOcrDraft(null);
    setActionError(null);
    setMarksLoading(true);
    try {
      const list = await marksApi.getAssessmentMarks(assessment.id);
      setMarks(list);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load marks.');
    } finally {
      setMarksLoading(false);
    }
  };

  const handleSaveMark = async () => {
    if (!selectedAssessment) return;
    setActionError(null);
    setNotice(null);

    const enrollmentId = Number(enrollmentIdInput.trim());
    const rawScore = Number(rawScoreInput.trim());
    if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
      setActionError('Enter a valid Enrollment ID.');
      return;
    }
    if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > selectedAssessment.maxScore) {
      setActionError(`Score must be between 0 and ${selectedAssessment.maxScore}.`);
      return;
    }

    setSavingMark(true);
    try {
      const res = await marksApi.saveBulkMarks(selectedAssessment.id, {
        marks: [{ enrollmentId, rawScore, absent: false }],
      });
      setMarks(res.marks);
      setEnrollmentIdInput('');
      setRawScoreInput('');
      setNotice(`Saved marks (${res.createdCount} created, ${res.updatedCount} updated).`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save mark.');
    } finally {
      setSavingMark(false);
    }
  };

  const handleSubmitAssessment = async () => {
    if (!selectedAssessment) return;
    setActionError(null);
    setNotice(null);
    try {
      const updated = await marksApi.submitAssessment(selectedAssessment.id);
      setSelectedAssessment(updated);
      setNotice('Assessment submitted for HOD review.');
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit assessment.');
    }
  };

  const handleDraftComment = async () => {
    if (!selectedEnrollment) {
      setActionError('Select a class and student before drafting a report comment.');
      return;
    }
    setActionError(null);
    setCommentDraft(null);
    setDraftingComment(true);
    try {
      const res = await aiApi.draftReportComment(
        selectedEnrollment.id,
        'ENCOURAGING_AND_CONSTRUCTIVE'
      );
      setCommentDraft(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to draft report comment.');
    } finally {
      setDraftingComment(false);
    }
  };

  const runMarkSheetOcr = async (asset: ImagePicker.ImagePickerAsset) => {
    if (!selectedAssessment) return;
    setActionError(null);
    setOcrLoading(true);
    try {
      const res = await aiApi.extractMarkSheet(
        {
          uri: asset.uri,
          name: asset.fileName ?? 'mark-sheet.jpg',
          type: asset.mimeType ?? 'image/jpeg',
        },
        selectedAssessment.id
      );
      setOcrDraft(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Mark-sheet OCR failed.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleCameraOcr = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setCameraDenied(true);
      return;
    }
    setCameraDenied(false);
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!res.canceled && res.assets[0]) {
      await runMarkSheetOcr(res.assets[0]);
    }
  };

  const handleGalleryOcr = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setActionError('Photo library permission is required to upload a mark sheet.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]) {
      await runMarkSheetOcr(res.assets[0]);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefreshAll()} />
      }
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Marks</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Enter assessment marks, preview mark-sheet OCR, and draft AI report comments.
        </Text>
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {actionError ? <ErrorBanner message={actionError} onRetry={() => setActionError(null)} /> : null}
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
            Camera access lets you photograph mark sheets for OCR preview. Enable it in Settings or
            upload a photo instead.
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
              onPress={() => void handleGalleryOcr()}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Upload a photo instead
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Assessments List */}
      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>Assessments</Text>
      {loading && !assessments ? (
        <SkeletonCard height={110} />
      ) : !assessments || assessments.length === 0 ? (
        <EmptyState
          icon="create-outline"
          title="No assessments found"
          description="Assessments created for your classes will appear here for mark entry."
          actionLabel="Refresh"
          onAction={() => void refresh()}
        />
      ) : (
        assessments.map((item) => {
          const isSelected = selectedAssessment?.id === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => void selectAssessment(item)}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: isSelected ? colors.activeTab : colors.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                  {item.name}
                </Text>
                <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>{item.status}</Text>
                </View>
              </View>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {item.className} · {item.subjectName} · Max {item.maxScore}
              </Text>
            </Pressable>
          );
        })
      )}

      {/* Selected Assessment Mark Entry & OCR */}
      {selectedAssessment ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            {selectedAssessment.name} — Entries
          </Text>

          <View style={styles.row}>
            <TextInput
              value={enrollmentIdInput}
              onChangeText={setEnrollmentIdInput}
              placeholder="Enrollment ID"
              placeholderTextColor={colors.textSecondary}
              keyboardType="number-pad"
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
              value={rawScoreInput}
              onChangeText={setRawScoreInput}
              placeholder={`Score / ${selectedAssessment.maxScore}`}
              placeholderTextColor={colors.textSecondary}
              keyboardType="decimal-pad"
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

          <View style={styles.row}>
            <Pressable
              disabled={savingMark}
              onPress={() => void handleSaveMark()}
              style={[
                styles.primaryBtn,
                styles.flex,
                { backgroundColor: colors.primaryButtonBg, opacity: savingMark ? 0.6 : 1 },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                {savingMark ? 'Saving...' : 'Save Mark'}
              </Text>
            </Pressable>
            {selectedAssessment.status === 'DRAFT' ? (
              <Pressable
                onPress={() => void handleSubmitAssessment()}
                style={[styles.secondaryBtn, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                  Submit to HOD
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.row}>
            <Pressable
              disabled={ocrLoading}
              onPress={() => void handleCameraOcr()}
              style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Scan Mark Sheet
              </Text>
            </Pressable>
            <Pressable
              disabled={ocrLoading}
              onPress={() => void handleGalleryOcr()}
              style={[styles.secondaryBtn, styles.flex, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Upload Mark Sheet
              </Text>
            </Pressable>
          </View>

          {ocrLoading ? <SkeletonCard height={90} /> : null}
          {ocrDraft ? (
            <View style={[styles.subBox, { borderColor: colors.border }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                OCR PREVIEW ({ocrDraft.matchedCount}/{ocrDraft.totalExtracted} matched — review
                before saving)
              </Text>
              {ocrDraft.rows.slice(0, 6).map((row, idx) => (
                <Text key={idx} style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                  {row.matchedStudentName ?? row.studentName ?? 'Unknown'} ·{' '}
                  {row.isAbsent ? 'ABSENT' : String(row.rawScore ?? '—')}
                </Text>
              ))}
            </View>
          ) : null}

          {marksLoading ? (
            <SkeletonCard height={72} />
          ) : marks.length > 0 ? (
            <View style={[styles.subBox, { borderColor: colors.border }]}>
              {marks.map((m) => (
                <View key={m.id} style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                    {m.studentName} ({m.admissionNumber})
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {m.absent ? 'ABSENT' : `${m.rawScore ?? '—'} (${m.percentage ?? '—'}%)`}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              No marks captured yet for this assessment.
            </Text>
          )}
        </View>
      ) : null}

      {/* AI Report Comment Drafting */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
          AI Report Comment Draft
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          Tone: ENCOURAGING_AND_CONSTRUCTIVE (preview before saving to report card).
        </Text>

        {/* Step 1: Class Selector */}
        <View style={styles.pickerSection}>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            1. Select Class
          </Text>
          {loadingClasses && !commentMeta ? (
            <SkeletonCard height={64} />
          ) : !commentMeta || commentMeta.classes.length === 0 ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              No active classes available.
            </Text>
          ) : (
            <View style={styles.chipsRow}>
              {commentMeta.classes.map((cls) => {
                const active = selectedCommentClass?.id === cls.id;
                return (
                  <Pressable
                    key={cls.id}
                    onPress={() => void handleSelectCommentClass(cls)}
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
                      {cls.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Step 2: Student Selector */}
        {selectedCommentClass ? (
          <View style={styles.pickerSection}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              2. Select Student ({selectedCommentClass.displayName})
            </Text>
            {loadingEnrollments ? (
              <SkeletonCard height={56} />
            ) : classEnrollments.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No students enrolled in {selectedCommentClass.displayName}.
              </Text>
            ) : (
              <Pressable
                onPress={() => setStudentModalVisible(true)}
                style={[
                  styles.selectorField,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: selectedEnrollment ? colors.activeTab : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.body,
                    {
                      color: selectedEnrollment ? colors.textPrimary : colors.textSecondary,
                      flex: 1,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {selectedEnrollment
                    ? `${selectedEnrollment.studentFullName} (${selectedEnrollment.admissionNumber})`
                    : 'Choose a student...'}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>▾</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        <Pressable
          disabled={!selectedEnrollment || draftingComment}
          onPress={() => void handleDraftComment()}
          style={[
            styles.primaryBtn,
            styles.fullWidthBtn,
            {
              backgroundColor: colors.primaryButtonBg,
              opacity: !selectedEnrollment || draftingComment ? 0.5 : 1,
            },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
            {draftingComment ? 'Drafting Comment...' : 'Draft Comment'}
          </Text>
        </Pressable>

        {draftingComment ? <SkeletonCard height={96} /> : null}
        {!draftingComment && commentDraft ? (
          <View
            style={[
              styles.commentPreviewBox,
              { backgroundColor: colors.background, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text
                style={[TYPOGRAPHY.caption, { color: colors.textSecondary, flex: 1 }]}
                numberOfLines={1}
              >
                {commentDraft.studentName} · {commentDraft.className} ({commentDraft.termName})
              </Text>
              <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>
                  {commentDraft.tone}
                </Text>
              </View>
            </View>
            <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
              {commentDraft.draftComment}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Lightweight Student Picker Modal */}
      <Modal
        visible={studentModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setStudentModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setStudentModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Select Student — {selectedCommentClass?.displayName ?? ''}
              </Text>
              <Pressable
                onPress={() => setStudentModalVisible(false)}
                style={[styles.secondaryBtn, { borderColor: colors.border }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Close</Text>
              </Pressable>
            </View>

            <ScrollView style={styles.modalList} contentContainerStyle={styles.modalListContent}>
              {classEnrollments.map((enrollment) => {
                const isSelected = selectedEnrollment?.id === enrollment.id;
                return (
                  <Pressable
                    key={enrollment.id}
                    onPress={() => {
                      setSelectedEnrollment(enrollment);
                      setCommentDraft(null);
                      setStudentModalVisible(false);
                    }}
                    style={[
                      styles.modalOption,
                      {
                        backgroundColor: isSelected ? colors.pillBg : colors.background,
                        borderColor: isSelected ? colors.activeTab : colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                        {enrollment.studentFullName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {enrollment.admissionNumber}
                      </Text>
                    </View>
                    {isSelected ? (
                      <View style={[styles.badge, { backgroundColor: colors.primaryButtonBg }]}>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                          Selected
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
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
  header: {
    gap: SPACING.xs,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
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
  primaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.sm,
  },
  subBox: {
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  pickerSection: {
    gap: SPACING.xs,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  selectorField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
  },
  fullWidthBtn: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
  },
  commentPreviewBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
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
    maxHeight: '75%',
  },
  modalList: {
    flexGrow: 0,
  },
  modalListContent: {
    gap: SPACING.sm,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
});
