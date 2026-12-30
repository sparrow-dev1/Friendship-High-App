import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { timetablesApi } from '../api/endpoints';
import {
  SchoolClassResponse,
  SchoolPeriodItem,
  SubjectResponse,
  TeacherOptionItem,
  TimetablePreviewRow,
} from '../api/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;

type PickerTarget =
  | { rowIndex: number; field: 'dayOfWeek' | 'matchedPeriodId' | 'matchedClassId' | 'matchedSubjectId' | 'matchedTeacherId' }
  | null;

interface TimetableUploadPreviewModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  periods: SchoolPeriodItem[];
  classes: SchoolClassResponse[];
  subjects: SubjectResponse[];
  teachers: TeacherOptionItem[];
}

export function TimetableUploadPreviewModal({
  visible,
  onClose,
  onSaved,
  periods,
  classes,
  subjects,
  teachers,
}: TimetableUploadPreviewModalProps) {
  const { colors } = useTheme();
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<TimetablePreviewRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  const teachablePeriods = useMemo(
    () => periods.filter((p) => p.periodType === 'LESSON' || p.periodType === 'FREE'),
    [periods]
  );

  const readyCount = useMemo(
    () =>
      rows.filter(
        (r) =>
          Boolean(r.dayOfWeek) &&
          Boolean(r.matchedPeriodId) &&
          Boolean(r.matchedClassId) &&
          Boolean(r.matchedSubjectId)
      ).length,
    [rows]
  );

  const needsReviewCount = rows.length - readyCount;

  const handleDownloadTemplate = async () => {
    setDownloading(true);
    setError(null);
    try {
      const csv = await timetablesApi.downloadCsvTemplate();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'timetable-template.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        await Share.share({
          title: 'timetable-template.csv',
          message: csv,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download CSV template.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePickAndParse = async () => {
    setError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/comma-separated-values',
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'image/*',
        ],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) {
        return;
      }
      const asset = picked.assets[0];
      setParsing(true);
      const preview = await timetablesApi.parse({
        uri: asset.uri,
        name: asset.name || 'timetable.csv',
        type: asset.mimeType || 'text/csv',
      });
      setFileName(preview.fileName);
      setWarnings(preview.warnings ?? []);
      setRows(preview.rows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse timetable file.');
    } finally {
      setParsing(false);
    }
  };

  const updateRow = (rowIndex: number, patch: Partial<TimetablePreviewRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowIndex !== rowIndex) return r;
        const next = { ...r, ...patch };
        const isReady =
          Boolean(next.dayOfWeek) &&
          Boolean(next.matchedPeriodId) &&
          Boolean(next.matchedClassId) &&
          Boolean(next.matchedSubjectId);
        return {
          ...next,
          status: isReady ? 'READY' : 'NEEDS_REVIEW',
          warning: isReady ? null : next.warning,
        };
      })
    );
  };

  const removeRow = (rowIndex: number) => {
    setRows((prev) => prev.filter((r) => r.rowIndex !== rowIndex));
  };

  const handleConfirmAndSave = async () => {
    const validRows = rows.filter(
      (r) => r.matchedPeriodId && r.matchedClassId && r.matchedSubjectId
    );
    if (validRows.length === 0) {
      setError('No valid timetable rows to save.');
      return;
    }
    if (needsReviewCount > 0) {
      setError(`Resolve or remove ${needsReviewCount} row(s) marked NEEDS REVIEW before saving.`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await timetablesApi.bulkConfirm({
        replaceExisting,
        rows: validRows.map((r) => ({
          dayOfWeek: r.dayOfWeek,
          periodId: r.matchedPeriodId as number,
          classId: r.matchedClassId as number,
          subjectId: r.matchedSubjectId as number,
          teacherId: r.matchedTeacherId ?? null,
          room: r.room ?? null,
        })),
      });
      onSaved(res.message);
      setRows([]);
      setFileName(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save timetable.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.topBar, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Upload Timetable</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              CSV template or AI/OCR PDF & image extraction with preview
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => void handleDownloadTemplate()}
              disabled={downloading}
              style={[styles.outlineBtn, { borderColor: colors.primaryColor, backgroundColor: colors.card }]}
            >
              <Ionicons name="download-outline" size={16} color={colors.primaryColor} />
              <Text style={[styles.outlineBtnText, { color: colors.primaryColor }]}>
                {downloading ? 'Downloading...' : 'Download CSV Template'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handlePickAndParse()}
              disabled={parsing}
              style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
            >
              {parsing ? (
                <ActivityIndicator size="small" color={colors.primaryButtonText} />
              ) : (
                <>
                  <Ionicons name="cloud-upload-outline" size={16} color={colors.primaryButtonText} />
                  <Text style={[styles.primaryBtnText, { color: colors.primaryButtonText }]}>Upload CSV / PDF / Image</Text>
                </>
              )}
            </Pressable>
          </View>

          {error ? (
            <View style={[styles.banner, { backgroundColor: colors.errorBg, borderColor: colors.error }]}>
              <Text style={{ color: colors.error, fontWeight: '600', fontSize: 12 }}>{error}</Text>
            </View>
          ) : null}

          {warnings.map((w, idx) => (
            <View key={idx} style={[styles.banner, { backgroundColor: colors.warningBg, borderColor: colors.warningText }]}>
              <Text style={{ color: colors.warningText, fontWeight: '600', fontSize: 12 }}>{w}</Text>
            </View>
          ))}

          {rows.length > 0 ? (
            <>
              <View style={[styles.summaryBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.summaryText, { color: colors.textPrimary }]}>
                  {fileName} · {rows.length} rows ({readyCount} Ready, {needsReviewCount} Needs Review)
                </Text>
                <View style={styles.switchRow}>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Replace term timetable</Text>
                  <Switch value={replaceExisting} onValueChange={setReplaceExisting} />
                </View>
              </View>

              {rows.map((row) => {
                const isReview = row.status === 'NEEDS_REVIEW' || !row.matchedPeriodId || !row.matchedClassId || !row.matchedSubjectId;
                return (
                  <View
                    key={row.rowIndex}
                    style={[
                      styles.rowCard,
                      {
                        backgroundColor: isReview ? colors.warningBg : colors.card,
                        borderColor: isReview ? colors.warningText : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.rowHeader}>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: isReview ? colors.warningText : colors.successText },
                        ]}
                      >
                        <Text style={styles.statusBadgeText}>
                          {isReview ? 'NEEDS REVIEW' : 'READY'}
                        </Text>
                      </View>
                      <Pressable onPress={() => removeRow(row.rowIndex)} hitSlop={8}>
                        <Ionicons name="close-circle-outline" size={20} color={colors.error} />
                      </Pressable>
                    </View>

                    {row.warning ? (
                      <Text style={[styles.warningText, { color: colors.error }]}>{row.warning}</Text>
                    ) : null}

                    <View style={styles.pillGrid}>
                      <Pressable
                        onPress={() => setPickerTarget({ rowIndex: row.rowIndex, field: 'dayOfWeek' })}
                        style={[styles.editPill, { borderColor: colors.border, backgroundColor: colors.card }]}
                      >
                        <Text style={[styles.pillLabel, { color: colors.textSecondary }]}>Day</Text>
                        <Text style={[styles.pillValue, { color: colors.textPrimary }]}>{row.dayOfWeek}</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setPickerTarget({ rowIndex: row.rowIndex, field: 'matchedPeriodId' })}
                        style={[
                          styles.editPill,
                          {
                            borderColor: row.matchedPeriodId ? colors.border : colors.error,
                            backgroundColor: colors.card,
                          },
                        ]}
                      >
                        <Text style={[styles.pillLabel, { color: colors.textSecondary }]}>Period</Text>
                        <Text style={[styles.pillValue, { color: row.matchedPeriodId ? colors.textPrimary : colors.error }]}>
                          {row.matchedPeriodLabel
                            ? `${row.matchedPeriodLabel} (${row.startTime ?? ''})`
                            : row.rawPeriod || 'Select Period'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setPickerTarget({ rowIndex: row.rowIndex, field: 'matchedClassId' })}
                        style={[
                          styles.editPill,
                          {
                            borderColor: row.matchedClassId ? colors.border : colors.error,
                            backgroundColor: colors.card,
                          },
                        ]}
                      >
                        <Text style={[styles.pillLabel, { color: colors.textSecondary }]}>Class</Text>
                        <Text style={[styles.pillValue, { color: row.matchedClassId ? colors.textPrimary : colors.error }]}>
                          {row.matchedClassName || row.rawClass || 'Select Class'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setPickerTarget({ rowIndex: row.rowIndex, field: 'matchedSubjectId' })}
                        style={[
                          styles.editPill,
                          {
                            borderColor: row.matchedSubjectId ? colors.border : colors.error,
                            backgroundColor: colors.card,
                          },
                        ]}
                      >
                        <Text style={[styles.pillLabel, { color: colors.textSecondary }]}>Subject</Text>
                        <Text style={[styles.pillValue, { color: row.matchedSubjectId ? colors.textPrimary : colors.error }]}>
                          {row.matchedSubjectName || row.rawSubject || 'Select Subject'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setPickerTarget({ rowIndex: row.rowIndex, field: 'matchedTeacherId' })}
                        style={[styles.editPill, { borderColor: colors.border, backgroundColor: colors.card }]}
                      >
                        <Text style={[styles.pillLabel, { color: colors.textSecondary }]}>Teacher</Text>
                        <Text style={[styles.pillValue, { color: colors.textPrimary }]}>
                          {row.matchedTeacherName || row.rawTeacher || 'Unassigned'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              <Pressable
                onPress={() => void handleConfirmAndSave()}
                disabled={saving}
                style={[styles.confirmBtn, { backgroundColor: colors.primaryButtonBg, opacity: saving ? 0.6 : 1 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.primaryButtonText} />
                ) : (
                  <Text style={[styles.confirmBtnText, { color: colors.primaryButtonText }]}>Confirm & Save Timetable ({readyCount})</Text>
                )}
              </Pressable>
            </>
          ) : (
            <View style={[styles.emptyBox, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Ionicons name="document-text-outline" size={32} color={colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Timetable Uploaded Yet</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                Download the CSV template or upload a CSV, Excel, PDF, or photo timetable to preview and verify slots before saving.
              </Text>
            </View>
          )}
        </ScrollView>

        <Modal visible={pickerTarget !== null} transparent animationType="fade" onRequestClose={() => setPickerTarget(null)}>
          <View style={styles.pickerOverlay}>
            <View style={[styles.pickerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.pickerHeader}>
                <Text style={[styles.pickerTitle, { color: colors.textPrimary }]}>Select Option</Text>
                <Pressable onPress={() => setPickerTarget(null)}>
                  <Ionicons name="close" size={22} color={colors.textPrimary} />
                </Pressable>
              </View>
              <ScrollView style={{ maxHeight: 340 }}>
                {pickerTarget?.field === 'dayOfWeek' &&
                  DAYS.map((d) => (
                    <Pressable
                      key={d}
                      onPress={() => {
                        updateRow(pickerTarget.rowIndex, { dayOfWeek: d });
                        setPickerTarget(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{d}</Text>
                    </Pressable>
                  ))}

                {pickerTarget?.field === 'matchedPeriodId' &&
                  teachablePeriods.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        updateRow(pickerTarget.rowIndex, {
                          matchedPeriodId: p.id,
                          matchedPeriodLabel: p.label,
                          matchedPeriodNumber: p.lessonNumber,
                          startTime: p.startTime,
                          endTime: p.endTime,
                        });
                        setPickerTarget(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>
                        {p.label} ({p.startTime} – {p.endTime})
                      </Text>
                    </Pressable>
                  ))}

                {pickerTarget?.field === 'matchedClassId' &&
                  classes.map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => {
                        updateRow(pickerTarget.rowIndex, {
                          matchedClassId: c.id,
                          matchedClassName: c.displayName,
                        });
                        setPickerTarget(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{c.displayName}</Text>
                    </Pressable>
                  ))}

                {pickerTarget?.field === 'matchedSubjectId' &&
                  subjects.map((s) => (
                    <Pressable
                      key={s.id}
                      onPress={() => {
                        updateRow(pickerTarget.rowIndex, {
                          matchedSubjectId: s.id,
                          matchedSubjectName: s.name,
                        });
                        setPickerTarget(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>
                        {s.name} ({s.code})
                      </Text>
                    </Pressable>
                  ))}

                {pickerTarget?.field === 'matchedTeacherId' &&
                  teachers.map((t) => (
                    <Pressable
                      key={t.userId}
                      onPress={() => {
                        updateRow(pickerTarget.rowIndex, {
                          matchedTeacherId: t.userId,
                          matchedTeacherName: t.fullName,
                        });
                        setPickerTarget(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{t.fullName}</Text>
                    </Pressable>
                  ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderBottomWidth: 1,
    paddingTop: Platform.OS === 'ios' ? 54 : SPACING.md,
  },
  title: { ...TYPOGRAPHY.sectionTitle },
  subtitle: { ...TYPOGRAPHY.caption, marginTop: 2 },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 48 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  outlineBtnText: { fontWeight: '700', fontSize: 13 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  banner: { borderWidth: 1, borderRadius: RADII.md, padding: SPACING.sm },
  summaryBar: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 8,
  },
  summaryText: { fontWeight: '700', fontSize: 13 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 8,
  },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.full },
  statusBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  warningText: { fontSize: 12, fontWeight: '600' },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  editPill: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    minWidth: '47%',
  },
  pillLabel: { fontSize: 10, fontWeight: '600' },
  pillValue: { fontSize: 12, fontWeight: '700', marginTop: 1 },
  confirmBtn: {
    borderRadius: RADII.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  confirmBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  emptyBox: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center' },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  pickerCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  pickerTitle: { ...TYPOGRAPHY.sectionTitle },
  pickerOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
});
