import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { schoolPeriodsApi } from '../api/endpoints';
import { SchoolPeriodItem, SchoolPeriodType } from '../api/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

const PERIOD_TYPES: SchoolPeriodType[] = ['LESSON', 'BREAK', 'LUNCH', 'ASSEMBLY', 'FREE'];

interface BellScheduleSectionProps {
  onScheduleUpdated?: (periods: SchoolPeriodItem[]) => void;
}

export function BellScheduleSection({ onScheduleUpdated }: BellScheduleSectionProps) {
  const { colors, isDark } = useTheme();
  const [periods, setPeriods] = useState<SchoolPeriodItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Auto-generate form
  const [showGenerator, setShowGenerator] = useState(false);
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('15:00');
  const [lessonMins, setLessonMins] = useState('40');
  const [breakStart, setBreakStart] = useState('10:10');
  const [breakMins, setBreakMins] = useState('30');
  const [lunchStart, setLunchStart] = useState('13:00');
  const [lunchMins, setLunchMins] = useState('45');

  // Add Period modal
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newStart, setNewStart] = useState('07:30');
  const [newEnd, setNewEnd] = useState('08:10');
  const [newType, setNewType] = useState<SchoolPeriodType>('LESSON');

  const loadPeriods = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await schoolPeriodsApi.list();
      setPeriods(list);
      onScheduleUpdated?.(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bell schedule.');
    } finally {
      setLoading(false);
    }
  }, [onScheduleUpdated]);

  useEffect(() => {
    void loadPeriods();
  }, [loadPeriods]);

  const handleGenerate = async () => {
    const duration = Number.parseInt(lessonMins.trim(), 10);
    if (!Number.isFinite(duration) || duration < 15 || duration > 120) {
      setError('Lesson duration must be between 15 and 120 minutes.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const list = await schoolPeriodsApi.generate({
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        lessonDurationMinutes: duration,
        breakStart: breakStart.trim() || undefined,
        breakDurationMinutes: breakMins.trim() ? Number.parseInt(breakMins.trim(), 10) : undefined,
        lunchStart: lunchStart.trim() || undefined,
        lunchDurationMinutes: lunchMins.trim() ? Number.parseInt(lunchMins.trim(), 10) : undefined,
        replaceExisting: true,
      });
      setPeriods(list);
      onScheduleUpdated?.(list);
      setShowGenerator(false);
      setNotice(`Generated ${list.length} daily bell schedule block(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate bell schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPeriod = async () => {
    if (!newLabel.trim()) {
      setError('Enter a period label (e.g., Period 1 or Break).');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const list = await schoolPeriodsApi.save({
        label: newLabel.trim(),
        startTime: newStart.trim(),
        endTime: newEnd.trim(),
        periodType: newType,
      });
      setPeriods(list);
      onScheduleUpdated?.(list);
      setAddModalVisible(false);
      setNewLabel('');
      setNotice('Period added to bell schedule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add period.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: SchoolPeriodItem) => {
    const runDelete = async (force: boolean) => {
      setSaving(true);
      setError(null);
      try {
        await schoolPeriodsApi.remove(item.id, force);
        await loadPeriods();
        setNotice(`Removed '${item.label}'.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to remove period.';
        if (!force && msg.toLowerCase().includes('linked')) {
          Alert.alert(
            'Period In Use',
            `${msg} Remove it anyway?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Remove Anyway',
                style: 'destructive',
                onPress: () => {
                  void runDelete(true);
                },
              },
            ]
          );
        } else {
          setError(msg);
        }
      } finally {
        setSaving(false);
      }
    };
    void runDelete(false);
  };

  const badgeColors = (type: SchoolPeriodType) => {
    switch (type) {
      case 'BREAK':
      case 'LUNCH':
        return { bg: colors.warningBg, text: colors.warningText };
      case 'ASSEMBLY':
        return { bg: colors.pillBg, text: colors.pillText };
      case 'FREE':
        return { bg: colors.inputBg, text: colors.textSecondary };
      default:
        return { bg: colors.primaryTintBg, text: colors.primaryColor };
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Bell Schedule</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Per-school daily periods, breaks, and closing times
          </Text>
        </View>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => setShowGenerator((v) => !v)}
          style={[styles.secondaryBtn, { borderColor: colors.primaryColor, backgroundColor: colors.primaryTintBg }]}
        >
          <Ionicons name="flash-outline" size={16} color={colors.primaryColor} />
          <Text style={[styles.secondaryBtnText, { color: colors.primaryColor }]}>
            {showGenerator ? 'Hide Generator' : 'Auto-Generate Schedule'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setAddModalVisible(true)}
          style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
        >
          <Ionicons name="add" size={16} color={colors.primaryButtonText} />
          <Text style={[styles.primaryBtnText, { color: colors.primaryButtonText }]}>Add Period</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={[styles.banner, { backgroundColor: colors.errorBg, borderColor: colors.error }]}>
          <Text style={[styles.bannerText, { color: colors.error }]}>{error}</Text>
        </View>
      ) : null}
      {notice ? (
        <View style={[styles.banner, { backgroundColor: colors.successBg, borderColor: colors.successText }]}>
          <Text style={[styles.bannerText, { color: colors.successText }]}>{notice}</Text>
        </View>
      ) : null}

      {showGenerator ? (
        <View style={[styles.generatorBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.genHeading, { color: colors.textPrimary }]}>
            Auto-Generate Daily Bell Schedule
          </Text>
          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Start Time</Text>
              <TextInput
                value={startTime}
                onChangeText={setStartTime}
                placeholder="07:30"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Closing Time</Text>
              <TextInput
                value={endTime}
                onChangeText={setEndTime}
                placeholder="15:00"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Lesson (mins)</Text>
              <TextInput
                value={lessonMins}
                onChangeText={setLessonMins}
                keyboardType="numeric"
                placeholder="40"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Break Start</Text>
              <TextInput
                value={breakStart}
                onChangeText={setBreakStart}
                placeholder="10:10"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Break Mins</Text>
              <TextInput
                value={breakMins}
                onChangeText={setBreakMins}
                keyboardType="numeric"
                placeholder="30"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Lunch Start</Text>
              <TextInput
                value={lunchStart}
                onChangeText={setLunchStart}
                placeholder="13:00"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
            <View style={styles.gridCol}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Lunch Mins</Text>
              <TextInput
                value={lunchMins}
                onChangeText={setLunchMins}
                keyboardType="numeric"
                placeholder="45"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
          </View>

          <Pressable
            onPress={() => void handleGenerate()}
            disabled={saving}
            style={[styles.generateBtn, { backgroundColor: colors.primaryButtonBg, opacity: saving ? 0.6 : 1 }]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.primaryButtonText} />
            ) : (
              <Text style={[styles.generateBtnText, { color: colors.primaryButtonText }]}>Generate & Apply Schedule</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator size="small" color={colors.primaryColor} style={{ marginVertical: SPACING.md }} />
      ) : periods.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
          No bell schedule configured yet. Tap Auto-Generate Schedule or + Add Period.
        </Text>
      ) : (
        <View style={styles.list}>
          {periods.map((p) => {
            const badge = badgeColors(p.periodType);
            return (
              <View
                key={p.id}
                style={[styles.periodRow, { borderColor: colors.border, backgroundColor: isDark ? colors.inputBg : colors.background }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.periodTime, { color: colors.textPrimary }]}>
                    {p.startTime} – {p.endTime} · {p.label}
                  </Text>
                </View>
                <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.typeBadgeText, { color: badge.text }]}>{p.periodType}</Text>
                </View>
                <Pressable onPress={() => handleDelete(p)} hitSlop={8} style={{ paddingLeft: 8 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      <Modal visible={addModalVisible} transparent animationType="fade" onRequestClose={() => setAddModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Add Bell Schedule Period</Text>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Label</Text>
            <TextInput
              value={newLabel}
              onChangeText={setNewLabel}
              placeholder="e.g. Period 1, Morning Break, Assembly"
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.inputBg }]}
            />

            <View style={styles.gridRow}>
              <View style={styles.gridCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Start (HH:mm)</Text>
                <TextInput
                  value={newStart}
                  onChangeText={setNewStart}
                  placeholder="07:30"
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.inputBg }]}
                />
              </View>
              <View style={styles.gridCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>End (HH:mm)</Text>
                <TextInput
                  value={newEnd}
                  onChangeText={setNewEnd}
                  placeholder="08:10"
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.inputBg }]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: SPACING.sm }]}>Type</Text>
            <View style={styles.typeGrid}>
              {PERIOD_TYPES.map((t) => {
                const active = newType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setNewType(t)}
                    style={[
                      styles.typePill,
                      {
                        borderColor: active ? colors.primaryButtonBg : colors.border,
                        backgroundColor: active ? colors.primaryButtonBg : colors.inputBg,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? colors.primaryButtonText : colors.textSecondary, fontWeight: '600', fontSize: 12 }}>
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setAddModalVisible(false)} style={[styles.modalBtn, { borderColor: colors.border, borderWidth: 1 }]}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleAddPeriod()}
                disabled={saving}
                style={[styles.modalBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={{ color: colors.primaryButtonText, fontWeight: '700' }}>{saving ? 'Saving...' : 'Save Period'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.sectionTitle,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  banner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  generatorBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  genHeading: {
    fontSize: 14,
    fontWeight: '700',
  },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  gridCol: {
    flex: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  generateBtn: {
    borderRadius: RADII.md,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  generateBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  emptyText: {
    fontSize: 13,
    paddingVertical: SPACING.sm,
  },
  list: {
    gap: 8,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
  },
  periodTime: {
    fontSize: 13,
    fontWeight: '600',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionTitle,
    marginBottom: 4,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  modalBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.md,
  },
});
