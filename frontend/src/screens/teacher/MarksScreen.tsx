import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { teacherHodApi } from '../../api/endpoints';
import {
  AnalyzeClassResponse,
  ClassStudentRow,
  HodDepartmentOverviewResponse,
  TeacherTodayResponse,
} from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

export type TeacherMarksMode = 'MARKS' | 'EXERCISE' | 'VERIFY';

interface TeacherMarksScreenProps {
  initialMode?: TeacherMarksMode;
  initialClassId?: number;
  initialSubjectId?: number;
}

export function TeacherMarksScreen({
  initialMode = 'MARKS',
  initialClassId,
  initialSubjectId,
}: TeacherMarksScreenProps) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<TeacherMarksMode>(initialMode);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(initialClassId ?? null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(initialSubjectId ?? null);

  // Students for the selected class
  const [students, setStudents] = useState<ClassStudentRow[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // Record Marks form state
  const [assessmentName, setAssessmentName] = useState('Mid-Term Test 1');
  const [assessmentType, setAssessmentType] = useState<'MID_TERM' | 'END_OF_TERM_PAPER' | 'COURSEWORK'>('MID_TERM');
  const [maxScore, setMaxScore] = useState('100');
  const [scoresByEnrollment, setScoresByEnrollment] = useState<Record<number, string>>({});
  const [absentByEnrollment, setAbsentByEnrollment] = useState<Record<number, boolean>>({});
  const [commentsByEnrollment, setCommentsByEnrollment] = useState<Record<number, string>>({});

  // Log Exercise form state
  const [exerciseTitle, setExerciseTitle] = useState('');
  const [exerciseMaxScore, setExerciseMaxScore] = useState('20');
  const [exerciseClassComment, setExerciseClassComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Embedded AI states
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrReviewBanner, setOcrReviewBanner] = useState<string | null>(null);
  const [draftingEnrollmentId, setDraftingEnrollmentId] = useState<number | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisModalOpen, setAnalysisModalOpen] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalyzeClassResponse | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialClassId) setSelectedClassId(initialClassId);
  }, [initialClassId]);

  useEffect(() => {
    if (initialSubjectId) setSelectedSubjectId(initialSubjectId);
  }, [initialSubjectId]);

  const { data, loading, refreshing, error, refresh } = useApi<{
    today: TeacherTodayResponse;
    dept: HodDepartmentOverviewResponse | null;
  }>(async () => {
    const today = await teacherHodApi.getTodayTimetable();
    let dept: HodDepartmentOverviewResponse | null = null;
    if (today.isHod) {
      try {
        dept = await teacherHodApi.getDepartmentOverview();
      } catch {
        dept = null;
      }
    }
    return { today, dept };
  }, []);

  const isHod = Boolean(data?.today.isHod);

  // Strictly scope class chips to classes assigned to this teacher by the Senior Master
  const assignedClassOptions = useMemo(() => {
    const seen = new Map<number, { id: number; displayName: string }>();
    for (const item of data?.today.assignedClasses ?? []) {
      if (!seen.has(item.classId)) {
        seen.set(item.classId, { id: item.classId, displayName: item.className });
      }
    }
    return Array.from(seen.values());
  }, [data]);

  // Strictly scope subject chips to subjects this teacher teaches for the selected class
  const assignedSubjectOptions = useMemo(() => {
    const seen = new Map<number, { id: number; code: string; name: string }>();
    for (const item of data?.today.assignedClasses ?? []) {
      if (selectedClassId !== null && item.classId !== selectedClassId) continue;
      if (!seen.has(item.subjectId)) {
        seen.set(item.subjectId, {
          id: item.subjectId,
          code: item.subjectCode,
          name: item.subjectName,
        });
      }
    }
    return Array.from(seen.values());
  }, [data, selectedClassId]);

  // Keep selectedClassId strictly within assigned classes
  useEffect(() => {
    if (assignedClassOptions.length === 0) {
      setSelectedClassId(null);
      return;
    }
    if (selectedClassId === null || !assignedClassOptions.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(assignedClassOptions[0].id);
    }
  }, [assignedClassOptions, selectedClassId]);

  // Keep selectedSubjectId strictly within subjects assigned to this teacher for the selected class
  useEffect(() => {
    if (assignedSubjectOptions.length === 0) {
      setSelectedSubjectId(null);
      return;
    }
    if (
      selectedSubjectId === null ||
      !assignedSubjectOptions.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId(assignedSubjectOptions[0].id);
    }
  }, [assignedSubjectOptions, selectedSubjectId]);

  // Fetch students whenever selectedClassId changes
  useEffect(() => {
    if (!selectedClassId) {
      setStudents([]);
      return;
    }
    let cancelled = false;
    setLoadingStudents(true);
    teacherHodApi
      .getClassStudents(selectedClassId)
      .then((rows) => {
        if (!cancelled) {
          setStudents(rows);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStudents([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingStudents(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  const handleRecordMarks = async () => {
    if (!selectedClassId || !selectedSubjectId) {
      setFormError('Select a class and a subject.');
      return;
    }
    if (!assessmentName.trim()) {
      setFormError('Enter an assessment name.');
      return;
    }
    const maxVal = Number(maxScore.trim());
    if (!Number.isFinite(maxVal) || maxVal <= 0) {
      setFormError('Enter a valid positive max score.');
      return;
    }
    const entries = students
      .filter((s) => absentByEnrollment[s.enrollmentId] || (scoresByEnrollment[s.enrollmentId] ?? '').trim() !== '')
      .map((s) => {
        const isAbsent = Boolean(absentByEnrollment[s.enrollmentId]);
        const raw = Number((scoresByEnrollment[s.enrollmentId] ?? '').trim());
        return {
          enrollmentId: s.enrollmentId,
          rawScore: isAbsent ? undefined : raw,
          absent: isAbsent,
          teacherComment: (commentsByEnrollment[s.enrollmentId] ?? '').trim() || undefined,
        };
      });

    if (entries.length === 0) {
      setFormError('Enter a score (or mark Absent) for at least one student.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await teacherHodApi.recordMarks({
        classId: selectedClassId,
        subjectId: selectedSubjectId,
        assessmentName: assessmentName.trim(),
        assessmentType,
        maxScore: maxVal,
        marks: entries,
      });
      setNotice(`Recorded ${res.marksSaved} marks for ${res.className} ${res.subjectName} (${res.assessmentName}).`);
      setScoresByEnrollment({});
      setAbsentByEnrollment({});
      setCommentsByEnrollment({});
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to record marks.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogExercise = async () => {
    if (!selectedClassId || !selectedSubjectId) {
      setFormError('Select a class and a subject.');
      return;
    }
    if (!exerciseTitle.trim()) {
      setFormError('Enter an exercise title (e.g. Exercise 4: Algebra).');
      return;
    }
    const maxVal = Number(exerciseMaxScore.trim());
    const studentComments = students
      .filter(
        (s) =>
          (scoresByEnrollment[s.enrollmentId] ?? '').trim() !== '' ||
          (commentsByEnrollment[s.enrollmentId] ?? '').trim() !== ''
      )
      .map((s) => {
        const scoreStr = (scoresByEnrollment[s.enrollmentId] ?? '').trim();
        return {
          enrollmentId: s.enrollmentId,
          score: scoreStr !== '' ? Number(scoreStr) : undefined,
          comment: (commentsByEnrollment[s.enrollmentId] ?? '').trim() || undefined,
        };
      });

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await teacherHodApi.logExercise({
        classId: selectedClassId,
        subjectId: selectedSubjectId,
        title: exerciseTitle.trim(),
        maxScore: Number.isFinite(maxVal) && maxVal > 0 ? maxVal : 20,
        classComment: exerciseClassComment.trim() || undefined,
        studentComments: studentComments.length > 0 ? studentComments : undefined,
      });
      setNotice(
        `Logged "${res.title}" (${res.className}). Weekly target: ${res.weeklyActual}/${res.weeklyTarget} (${res.weeklyProgressPct}%).`
      );
      setExerciseTitle('');
      setExerciseClassComment('');
      setScoresByEnrollment({});
      setCommentsByEnrollment({});
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to log exercise.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAssessment = async (assessmentId: number) => {
    setVerifyingId(assessmentId);
    setFormError(null);
    try {
      const res = await teacherHodApi.verifyDepartmentAssessment(assessmentId);
      setNotice(`Verified "${res.name}" (${res.className} · ${res.subjectName}).`);
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to verify assessment.');
    } finally {
      setVerifyingId(null);
    }
  };

  const runOcrWithSource = async (useCamera: boolean) => {
    if (!selectedClassId) {
      setFormError('Select an assigned class first.');
      return;
    }
    setFormError(null);
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError(useCamera ? 'Camera permission is required to scan mark sheets.' : 'Gallery permission is required.');
        return;
      }

      const pickerResult = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

      if (pickerResult.canceled || !pickerResult.assets?.[0]) {
        return;
      }
      const asset = pickerResult.assets[0];
      setScanningOcr(true);
      const scan = await teacherHodApi.ocrScanMarkSheet(selectedClassId, {
        uri: asset.uri,
        name: asset.fileName || 'mark-sheet.jpg',
        type: asset.mimeType || 'image/jpeg',
      });

      if (scan.rows.length > 0) {
        setScoresByEnrollment((prev) => {
          const next = { ...prev };
          for (const row of scan.rows) {
            if (row.matched && row.enrollmentId != null && !row.absent && row.score != null) {
              next[row.enrollmentId] = String(row.score);
            }
          }
          return next;
        });
        setAbsentByEnrollment((prev) => {
          const next = { ...prev };
          for (const row of scan.rows) {
            if (row.matched && row.enrollmentId != null) {
              next[row.enrollmentId] = row.absent;
            }
          }
          return next;
        });
      }
      setOcrReviewBanner(scan.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to scan mark sheet.');
    } finally {
      setScanningOcr(false);
    }
  };

  const handleScanSheet = () => {
    if (Platform.OS === 'web') {
      void runOcrWithSource(false);
      return;
    }
    Alert.alert('Scan Mark Sheet', 'Choose image source for AI OCR extraction (draft only):', [
      { text: 'Camera', onPress: () => void runOcrWithSource(true) },
      { text: 'Photo Library', onPress: () => void runOcrWithSource(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleDraftComment = async (student: ClassStudentRow) => {
    if (!selectedClassId || !selectedSubjectId) {
      setFormError('Select a class and subject first.');
      return;
    }
    setDraftingEnrollmentId(student.enrollmentId);
    setFormError(null);
    try {
      const scoreRaw = (scoresByEnrollment[student.enrollmentId] ?? '').trim();
      const parsedScore = scoreRaw !== '' ? Number(scoreRaw) : undefined;
      const maxVal = Number((mode === 'MARKS' ? maxScore : exerciseMaxScore).trim());
      const res = await teacherHodApi.draftStudentComment({
        studentId: student.studentId,
        classId: selectedClassId,
        subjectId: selectedSubjectId,
        score: parsedScore !== undefined && Number.isFinite(parsedScore) ? parsedScore : undefined,
        maxScore: Number.isFinite(maxVal) && maxVal > 0 ? maxVal : 100,
      });
      setCommentsByEnrollment((prev) => ({
        ...prev,
        [student.enrollmentId]: res.comment,
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to draft comment.');
    } finally {
      setDraftingEnrollmentId(null);
    }
  };

  const handleAnalyzeClass = async () => {
    if (!selectedClassId || !selectedSubjectId) {
      setFormError('Select a class and subject first.');
      return;
    }
    setAnalyzing(true);
    setFormError(null);
    try {
      const maxVal = Number((mode === 'MARKS' ? maxScore : exerciseMaxScore).trim());
      const entries = students
        .filter(
          (s) =>
            absentByEnrollment[s.enrollmentId] ||
            (scoresByEnrollment[s.enrollmentId] ?? '').trim() !== ''
        )
        .map((s) => {
          const isAbs = Boolean(absentByEnrollment[s.enrollmentId]);
          const raw = Number((scoresByEnrollment[s.enrollmentId] ?? '').trim());
          return {
            studentName: s.fullName,
            score: isAbs || !Number.isFinite(raw) ? undefined : raw,
            absent: isAbs,
          };
        });

      const res = await teacherHodApi.analyzeClassMarks({
        classId: selectedClassId,
        subjectId: selectedSubjectId,
        assessmentName: mode === 'MARKS' ? assessmentName.trim() : exerciseTitle.trim() || 'Exercise',
        maxScore: Number.isFinite(maxVal) && maxVal > 0 ? maxVal : 100,
        entries: entries.length > 0 ? entries : undefined,
      });
      setAnalysisResult(res);
      setAnalysisModalOpen(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to analyze class marks.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            Marks &amp; Exercises
          </Text>

          {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
          {formError ? (
            <View style={[styles.banner, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Text style={[TYPOGRAPHY.caption, { color: '#DC2626' }]}>{formError}</Text>
            </View>
          ) : null}
          {notice ? (
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.successBg, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
            </View>
          ) : null}

          {/* Mode Toggle: Record Marks | Log Exercise | (Dept Verify for H.O.D.) */}
          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {(
              [
                { key: 'MARKS', label: 'Record Marks' },
                { key: 'EXERCISE', label: 'Log Exercise' },
                ...(isHod ? [{ key: 'VERIFY', label: 'Dept Verify' }] : []),
              ] as Array<{ key: TeacherMarksMode; label: string }>
            ).map((tab) => {
              const active = mode === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => {
                    setFormError(null);
                    setMode(tab.key);
                  }}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: colors.primaryButtonBg },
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
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading && !data ? (
            <SkeletonCard height={180} />
          ) : mode === 'VERIFY' && isHod ? (
            /* H.O.D. DEPARTMENT VERIFICATION QUEUE */
            !data?.dept || data.dept.pendingAssessments.length === 0 ? (
              <EmptyState
                icon="checkmark-done-circle-outline"
                title="All department marks verified"
                description="Submitted assessments from teachers in your department will appear here for H.O.D. sign-off."
              />
            ) : (
              data.dept.pendingAssessments.map((a) => (
                <View
                  key={a.assessmentId}
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                        {a.name}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {a.className} · {a.subjectName} · {a.teacherName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {a.assessmentType} · {a.marksCount} marks · {a.status}
                      </Text>
                    </View>
                    <Pressable
                      disabled={verifyingId === a.assessmentId}
                      onPress={() => void handleVerifyAssessment(a.assessmentId)}
                      style={[
                        styles.verifyBtn,
                        {
                          backgroundColor: colors.primaryButtonBg,
                          opacity: verifyingId === a.assessmentId ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color={colors.primaryButtonText} />
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          { color: colors.primaryButtonText, fontWeight: '700' },
                        ]}
                      >
                        {verifyingId === a.assessmentId ? '...' : 'Verify'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )
          ) : assignedClassOptions.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No classes assigned yet"
              description="You will only see classes assigned to you by the Senior Master on the Master Timetable."
            />
          ) : (
            /* RECORD MARKS OR LOG EXERCISE */
            <>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                My Assigned Classes
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {assignedClassOptions.map((cls) => {
                  const active = selectedClassId === cls.id;
                  return (
                    <Pressable
                      key={cls.id}
                      onPress={() => setSelectedClassId(cls.id)}
                      style={[
                        styles.chip,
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
                            fontWeight: active ? '700' : '500',
                          },
                        ]}
                      >
                        {cls.displayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                My Assigned Subjects
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {assignedSubjectOptions.map((subj) => {
                  const active = selectedSubjectId === subj.id;
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => setSelectedSubjectId(subj.id)}
                      style={[
                        styles.chip,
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
                            fontWeight: active ? '700' : '500',
                          },
                        ]}
                      >
                        {subj.code} · {subj.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {mode === 'MARKS' ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Assessment Details
                  </Text>
                  <View style={styles.inlineInputs}>
                    <TextInput
                      value={assessmentName}
                      onChangeText={setAssessmentName}
                      placeholder="Assessment name"
                      placeholderTextColor={colors.textSecondary}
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
                      value={maxScore}
                      onChangeText={setMaxScore}
                      placeholder="Max"
                      keyboardType="numeric"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.input,
                        styles.maxInput,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.typeRow}>
                    {(
                      [
                        { key: 'MID_TERM', label: 'Mid-Term' },
                        { key: 'END_OF_TERM_PAPER', label: 'End of Term' },
                        { key: 'COURSEWORK', label: 'Coursework' },
                      ] as const
                    ).map((opt) => {
                      const active = assessmentType === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setAssessmentType(opt.key)}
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
              ) : (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Exercise Details (updates Senior Master, Deputy &amp; Head progress)
                  </Text>
                  <View style={styles.inlineInputs}>
                    <TextInput
                      value={exerciseTitle}
                      onChangeText={setExerciseTitle}
                      placeholder="e.g. Exercise 4: Quadratic Equations"
                      placeholderTextColor={colors.textSecondary}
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
                      value={exerciseMaxScore}
                      onChangeText={setExerciseMaxScore}
                      placeholder="Out of"
                      keyboardType="numeric"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.input,
                        styles.maxInput,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                  </View>
                  <TextInput
                    value={exerciseClassComment}
                    onChangeText={setExerciseClassComment}
                    placeholder="Overall class performance note (optional)"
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
                </View>
              )}

              {/* Compact Embedded AI Action Bar above Student List */}
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Students ({students.length})
                </Text>
                <View style={styles.aiActionBar}>
                  {mode === 'MARKS' ? (
                    <Pressable
                      disabled={scanningOcr || !selectedClassId}
                      onPress={handleScanSheet}
                      style={[
                        styles.aiActionChip,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          opacity: scanningOcr ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="scan-outline" size={14} color={colors.primaryColor} />
                      <Text style={[styles.aiActionText, { color: colors.textPrimary }]}>
                        {scanningOcr ? 'Scanning...' : 'Scan Sheet'}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    disabled={analyzing || !selectedClassId || !selectedSubjectId}
                    onPress={() => void handleAnalyzeClass()}
                    style={[
                      styles.aiActionChip,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        borderColor: colors.primaryButtonBg,
                        opacity: analyzing ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="sparkles-outline" size={14} color={colors.primaryButtonText} />
                    <Text style={[styles.aiActionText, { color: colors.primaryButtonText }]}>
                      {analyzing ? 'Analyzing...' : 'Analyze'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {ocrReviewBanner ? (
                <View
                  style={[
                    styles.ocrBanner,
                    { backgroundColor: colors.card, borderColor: colors.primaryColor },
                  ]}
                >
                  <Ionicons name="sparkles" size={15} color={colors.primaryColor} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, flex: 1 }]}>
                    {ocrReviewBanner}
                  </Text>
                  <Pressable onPress={() => setOcrReviewBanner(null)}>
                    <Ionicons name="close" size={16} color={colors.textSecondary} />
                  </Pressable>
                </View>
              ) : null}

              {loadingStudents ? (
                <SkeletonCard height={100} />
              ) : students.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No enrolled students found for this class.
                </Text>
              ) : (
                students.map((s) => {
                  const isAbs = Boolean(absentByEnrollment[s.enrollmentId]);
                  return (
                    <View
                      key={s.enrollmentId}
                      style={[
                        styles.studentCard,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={styles.flex}>
                          <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                            {s.fullName}
                          </Text>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                            {s.admissionNumber}
                          </Text>
                        </View>
                        {mode === 'MARKS' ? (
                          <Pressable
                            onPress={() =>
                              setAbsentByEnrollment((prev) => ({
                                ...prev,
                                [s.enrollmentId]: !isAbs,
                              }))
                            }
                            style={[
                              styles.absToggle,
                              {
                                backgroundColor: isAbs ? '#FEE2E2' : colors.background,
                                borderColor: isAbs ? '#DC2626' : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                TYPOGRAPHY.caption,
                                { color: isAbs ? '#DC2626' : colors.textSecondary, fontWeight: '700' },
                              ]}
                            >
                              {isAbs ? 'Absent' : 'Present'}
                            </Text>
                          </Pressable>
                        ) : null}
                        <TextInput
                          editable={!isAbs}
                          value={isAbs ? '' : (scoresByEnrollment[s.enrollmentId] ?? '')}
                          onChangeText={(txt) =>
                            setScoresByEnrollment((prev) => ({ ...prev, [s.enrollmentId]: txt }))
                          }
                          placeholder={isAbs ? 'ABS' : 'Score'}
                          keyboardType="numeric"
                          placeholderTextColor={colors.textSecondary}
                          style={[
                            styles.scoreInput,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.border,
                              color: colors.textPrimary,
                              opacity: isAbs ? 0.5 : 1,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.commentRow}>
                        <TextInput
                          value={commentsByEnrollment[s.enrollmentId] ?? ''}
                          onChangeText={(txt) =>
                            setCommentsByEnrollment((prev) => ({ ...prev, [s.enrollmentId]: txt }))
                          }
                          placeholder="Performance comment (optional)"
                          placeholderTextColor={colors.textSecondary}
                          style={[
                            styles.commentInput,
                            styles.flex,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.border,
                              color: colors.textPrimary,
                            },
                          ]}
                        />
                        <Pressable
                          disabled={draftingEnrollmentId === s.enrollmentId}
                          onPress={() => void handleDraftComment(s)}
                          style={[
                            styles.sparkBtn,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          {draftingEnrollmentId === s.enrollmentId ? (
                            <ActivityIndicator size="small" color={colors.primaryColor} />
                          ) : (
                            <>
                              <Ionicons name="sparkles-outline" size={14} color={colors.primaryColor} />
                              <Text style={[styles.sparkText, { color: colors.textPrimary }]}>
                                Draft
                              </Text>
                            </>
                          )}
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}

              <Pressable
                disabled={submitting}
                onPress={() => void (mode === 'MARKS' ? handleRecordMarks() : handleLogExercise())}
                style={[
                  styles.submitBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: submitting ? 0.6 : 1 },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  {submitting
                    ? 'Saving...'
                    : mode === 'MARKS'
                      ? 'Save Student Marks'
                      : 'Log Exercise & Update Progress'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>

      {/* CLASS ANALYSIS BOTTOM-SHEET MODAL */}
      <Modal
        visible={analysisModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAnalysisModalOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAnalysisModalOpen(false)}
          />
          {analysisResult ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {analysisResult.className} · {analysisResult.subjectName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {analysisResult.aiPowered ? 'Gemini AI Class Insights' : 'Live Class Summary'} ·{' '}
                    {analysisResult.gradedCount} learners graded
                  </Text>
                </View>
                <Pressable onPress={() => setAnalysisModalOpen(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <View style={styles.analysisStatsRow}>
                <View
                  style={[
                    styles.analysisStatBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.analysisBigNum,
                      { color: analysisResult.passRatePct >= 70 ? '#16A34A' : '#EA580C' },
                    ]}
                  >
                    {analysisResult.passRatePct}%
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Pass Rate (≥50%)
                  </Text>
                </View>
                <View
                  style={[
                    styles.analysisStatBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.analysisBigNum, { color: colors.textPrimary }]}>
                    {analysisResult.averagePct}%
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Class Average
                  </Text>
                </View>
                <View
                  style={[
                    styles.analysisStatBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.analysisBigNum,
                      { color: analysisResult.belowFiftyLearners.length > 0 ? '#DC2626' : '#16A34A' },
                    ]}
                  >
                    {analysisResult.belowFiftyLearners.length}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Below 50%
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.takeawayBox,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                  Key Takeaways
                </Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                  {analysisResult.summary}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {analysisResult.exerciseGapNote}
                </Text>
              </View>

              {analysisResult.belowFiftyLearners.length > 0 ? (
                <ScrollView style={styles.atRiskScroll} contentContainerStyle={{ gap: 6 }}>
                  <Text style={[TYPOGRAPHY.caption, { color: '#DC2626', fontWeight: '700' }]}>
                    Learners Needing Attention (&lt;50%)
                  </Text>
                  {analysisResult.belowFiftyLearners.map((learner, idx) => (
                    <View
                      key={`${learner.studentName}-${idx}`}
                      style={[
                        styles.atRiskRow,
                        { backgroundColor: colors.background, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                        {learner.studentName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: '#DC2626', fontWeight: '700' }]}>
                        {learner.scorePct}%
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              ) : null}

              <Pressable
                onPress={() => setAnalysisModalOpen(false)}
                style={[styles.submitBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  Done
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  inner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 12,
  },
  banner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flex: { flex: 1 },
  inlineInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  maxInput: {
    width: 78,
    textAlign: 'center',
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  studentCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
    gap: 8,
  },
  absToggle: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scoreInput: {
    width: 68,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    textAlign: 'center',
  },
  commentInput: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  submitBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: RADII.md,
    marginTop: 4,
  },
  aiActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  aiActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ocrBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sparkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sparkText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '80%',
    alignSelf: 'center',
    borderTopLeftRadius: RADII.lg,
    borderTopRightRadius: RADII.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  analysisStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  analysisStatBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
    alignItems: 'center',
  },
  analysisBigNum: {
    fontSize: 20,
    fontWeight: '800',
  },
  takeawayBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 6,
  },
  atRiskScroll: {
    maxHeight: 160,
  },
  atRiskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
