import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminApi } from '../../api/endpoints';
import { SchoolSummaryItem, SupportRequestItem, TicketPriority } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { AdminRequestQuickFilter } from './AdminHomeScreen';

interface AdminRequestsScreenProps {
  initialTypeFilter?: AdminRequestQuickFilter;
  initialSchoolId?: number | null;
  autoOpenCreate?: boolean;
  onAutoOpenConsumed?: () => void;
}

const TOP_PILLS: Array<{ key: AdminRequestQuickFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'PASSWORD_RESET', label: 'Password Resets' },
  { key: 'SUPPORT_ISSUE', label: 'Staff Issues' },
  { key: 'RESOLVED', label: 'Resolved' },
];

const PRIORITIES: TicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export function AdminRequestsScreen({
  initialTypeFilter = 'ALL',
  initialSchoolId = null,
  autoOpenCreate = false,
  onAutoOpenConsumed,
}: AdminRequestsScreenProps) {
  const { colors } = useTheme();
  const [activePill, setActivePill] = useState<AdminRequestQuickFilter>(initialTypeFilter);
  const [selectedSchoolId, setSelectedSchoolId] = useState<number | null>(initialSchoolId);
  const [schoolPickerOpen, setSchoolPickerOpen] = useState(false);

  // Resolve modal state
  const [activeRequest, setActiveRequest] = useState<SupportRequestItem | null>(null);
  const [tempPassword, setTempPassword] = useState('Password123!');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Ticket modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createSchoolId, setCreateSchoolId] = useState<number | null>(initialSchoolId);
  const [createType, setCreateType] = useState<'SUPPORT_ISSUE' | 'PASSWORD_RESET'>('SUPPORT_ISSUE');
  const [createRequester, setCreateRequester] = useState('');
  const [createSubject, setCreateSubject] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createPriority, setCreatePriority] = useState<TicketPriority>('NORMAL');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    setActivePill(initialTypeFilter);
  }, [initialTypeFilter]);

  useEffect(() => {
    setSelectedSchoolId(initialSchoolId);
    if (initialSchoolId !== null) {
      setCreateSchoolId(initialSchoolId);
    }
  }, [initialSchoolId]);

  const { data: schools } = useApi(() => adminApi.listSchools(), [], 'admin-schools-filter');

  useEffect(() => {
    if (autoOpenCreate) {
      setCreateSchoolId(initialSchoolId ?? schools?.[0]?.id ?? null);
      setCreateOpen(true);
      onAutoOpenConsumed?.();
    }
  }, [autoOpenCreate, initialSchoolId, schools, onAutoOpenConsumed]);

  const queryStatus = activePill === 'RESOLVED' ? 'RESOLVED' : 'OPEN';
  const queryType =
    activePill === 'PASSWORD_RESET'
      ? 'PASSWORD_RESET'
      : activePill === 'SUPPORT_ISSUE'
        ? 'SUPPORT_ISSUE'
        : 'ALL';

  const { data, loading, refreshing, error, refresh } = useApi(
    () =>
      adminApi.listRequests({
        schoolId: selectedSchoolId,
        status: queryStatus,
        type: queryType,
      }),
    [selectedSchoolId, queryStatus, queryType]
  );

  const selectedSchoolName =
    selectedSchoolId !== null
      ? schools?.find((s) => s.id === selectedSchoolId)?.name ?? `School #${selectedSchoolId}`
      : 'All Schools';

  const openResolveModal = (item: SupportRequestItem) => {
    setActiveRequest(item);
    setTempPassword('Password123!');
    setResolutionNote('');
    setResolveError(null);
  };

  const handleConfirmResolve = async () => {
    if (!activeRequest) return;
    const isPasswordReset = activeRequest.requestType === 'PASSWORD_RESET';
    if (isPasswordReset && tempPassword.trim().length < 6) {
      setResolveError('Temporary password must be at least 6 characters.');
      return;
    }

    setResolving(true);
    setResolveError(null);
    try {
      const updated = await adminApi.resolveRequest(activeRequest.id, {
        newPassword: isPasswordReset ? tempPassword.trim() : undefined,
        resolutionNote: resolutionNote.trim() || undefined,
      });

      const issuedPwd = updated.temporaryPassword || (isPasswordReset ? tempPassword.trim() : null);
      const msg = isPasswordReset
        ? `Approved password reset for ${activeRequest.requesterName || activeRequest.requesterIdentifier} (${activeRequest.schoolName || 'School'}). Temp password: ${issuedPwd}`
        : `Resolved ticket #${activeRequest.id} for ${activeRequest.schoolName || 'School'}.`;

      setNotice(msg);
      setActiveRequest(null);
      await refresh();
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Unable to resolve request.');
    } finally {
      setResolving(false);
    }
  };

  const openCreateTicketModal = () => {
    setCreateSchoolId(selectedSchoolId ?? schools?.[0]?.id ?? null);
    setCreateType('SUPPORT_ISSUE');
    setCreateRequester('');
    setCreateSubject('');
    setCreateDesc('');
    setCreatePriority('NORMAL');
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateTicket = async () => {
    if (!createSchoolId) {
      setCreateError('Select a school for this ticket.');
      return;
    }
    if (!createSubject.trim()) {
      setCreateError('Enter a short ticket subject.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await adminApi.createRequest({
        schoolId: createSchoolId,
        requestType: createType,
        category: createType === 'PASSWORD_RESET' ? 'PASSWORD_RESET' : 'ADMIN_SUPPORT',
        requesterIdentifier: createRequester.trim() || undefined,
        requesterName: createRequester.trim() || undefined,
        priority: createPriority,
        subject: createSubject.trim(),
        description: createDesc.trim() || undefined,
      });
      setCreateOpen(false);
      setNotice(`Created ticket #${created.id} for ${created.schoolName || 'selected school'}.`);
      await refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create support ticket.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyNotice = async () => {
    if (!notice) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(notice);
    } else {
      await Share.share({ message: notice });
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header + Create Ticket Button */}
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              Global Support Queue
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Cross-school password resets and staff support tickets.
            </Text>
          </View>
          <Pressable
            onPress={openCreateTicketModal}
            style={({ pressed }) => [
              styles.redBtn,
              { backgroundColor: colors.primaryButtonBg, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="add" size={17} color={colors.primaryButtonText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
              Create Ticket
            </Text>
          </Pressable>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {notice ? (
          <Pressable
            onPress={() => void handleCopyNotice()}
            style={[
              styles.noticeBox,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text selectable style={[TYPOGRAPHY.caption, { color: colors.successText, flex: 1 }]}>
              {notice}
            </Text>
            <Ionicons name="copy-outline" size={16} color={colors.successText} />
          </Pressable>
        ) : null}

        {/* School Dropdown Filter */}
        <Pressable
          onPress={() => setSchoolPickerOpen(true)}
          style={[
            styles.dropdownBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowCenter}>
            <Ionicons name="business-outline" size={16} color={colors.textSecondary} />
            <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
              {selectedSchoolName}
            </Text>
          </View>
          <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
        </Pressable>

        {/* Top Filter Pills: All | Password Resets | Staff Issues | Resolved */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsRow}
        >
          {TOP_PILLS.map((pill) => {
            const active = activePill === pill.key;
            return (
              <Pressable
                key={pill.key}
                onPress={() => setActivePill(pill.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.primaryButtonBg : colors.card,
                    borderColor: active ? colors.primaryButtonBg : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: active ? colors.primaryButtonText : colors.textPrimary, fontWeight: '700' },
                  ]}
                >
                  {pill.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Request Cards */}
        {loading && !data ? (
          <>
            <SkeletonCard height={116} />
            <SkeletonCard height={116} />
          </>
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title={activePill === 'RESOLVED' ? 'No resolved tickets yet' : 'Queue is clear'}
            description="No matching password resets or support tickets for the selected school filter."
          />
        ) : (
          data.map((item) => {
            const isReset = item.requestType === 'PASSWORD_RESET';
            const isOpen = item.status === 'OPEN';
            return (
              <View
                key={item.id}
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.badgesWrap}>
                    {item.schoolName ? (
                      <View
                        style={[
                          styles.schoolPill,
                          { backgroundColor: colors.pillBg, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.pillSmallText, { color: colors.pillText }]}>
                          {item.schoolName}
                        </Text>
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.typePill,
                        { backgroundColor: isReset ? '#FEF2F2' : '#FFF7ED' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillSmallText,
                          { color: isReset ? '#DC2626' : '#EA580C' },
                        ]}
                      >
                        {isReset ? 'PASSWORD RESET' : item.category}
                      </Text>
                    </View>
                    {item.priority && item.priority !== 'NORMAL' ? (
                      <View
                        style={[
                          styles.typePill,
                          {
                            backgroundColor:
                              item.priority === 'URGENT' || item.priority === 'HIGH'
                                ? '#FEE2E2'
                                : colors.pillBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillSmallText,
                            {
                              color:
                                item.priority === 'URGENT' || item.priority === 'HIGH'
                                  ? '#DC2626'
                                  : colors.textSecondary,
                            },
                          ]}
                        >
                          {item.priority}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    #{item.id}
                  </Text>
                </View>

                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                  {item.subject}
                </Text>

                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {item.requesterName || 'Staff'} · {item.requesterIdentifier}
                </Text>

                {item.description ? (
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                    {item.description}
                  </Text>
                ) : null}

                {isOpen ? (
                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => openResolveModal(item)}
                      style={({ pressed }) => [
                        styles.redBtn,
                        { backgroundColor: colors.primaryButtonBg, opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Ionicons
                        name={isReset ? 'key-outline' : 'checkmark-circle-outline'}
                        size={16}
                        color={colors.primaryButtonText}
                      />
                      <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                        {isReset ? 'Approve Reset' : 'Mark Resolved'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={[styles.resolvedFooter, { borderTopColor: colors.border }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                      Resolved{item.resolvedByName ? ` by ${item.resolvedByName}` : ''}
                      {item.resolutionNote ? ` — ${item.resolutionNote}` : ''}
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* SCHOOL FILTER PICKER MODAL */}
      <Modal
        visible={schoolPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSchoolPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSchoolPickerOpen(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Filter by School
              </Text>
              <Pressable onPress={() => setSchoolPickerOpen(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 6 }}>
              <Pressable
                onPress={() => {
                  setSelectedSchoolId(null);
                  setSchoolPickerOpen(false);
                }}
                style={[
                  styles.schoolOption,
                  {
                    backgroundColor: selectedSchoolId === null ? '#DC2626' : colors.background,
                    borderColor: selectedSchoolId === null ? '#DC2626' : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.body,
                    {
                      color: selectedSchoolId === null ? '#FFFFFF' : colors.textPrimary,
                      fontWeight: '600',
                    },
                  ]}
                >
                  All Schools
                </Text>
              </Pressable>
              {(schools ?? []).map((school: SchoolSummaryItem) => {
                const active = selectedSchoolId === school.id;
                return (
                  <Pressable
                    key={school.id}
                    onPress={() => {
                      setSelectedSchoolId(school.id);
                      setSchoolPickerOpen(false);
                    }}
                    style={[
                      styles.schoolOption,
                      {
                        backgroundColor: active ? '#DC2626' : colors.background,
                        borderColor: active ? '#DC2626' : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        { color: active ? '#FFFFFF' : colors.textPrimary, fontWeight: '600' },
                      ]}
                    >
                      {school.name}
                    </Text>
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: active ? '#FEE2E2' : colors.textSecondary },
                      ]}
                    >
                      {school.registrationNumber ?? '—'} · {school.status}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* APPROVE RESET / RESOLVE TICKET MODAL */}
      <Modal
        visible={activeRequest !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveRequest(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setActiveRequest(null)} />
          {activeRequest ? (
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {activeRequest.requestType === 'PASSWORD_RESET'
                    ? 'Approve Password Reset'
                    : 'Resolve Support Ticket'}
                </Text>
                <Pressable onPress={() => setActiveRequest(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {activeRequest.schoolName || 'School'} ·{' '}
                {activeRequest.requesterName || activeRequest.requesterIdentifier}
              </Text>

              {resolveError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{resolveError}</Text>
              ) : null}

              {activeRequest.requestType === 'PASSWORD_RESET' ? (
                <View style={{ gap: 4 }}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    New Temporary Password
                  </Text>
                  <TextInput
                    value={tempPassword}
                    onChangeText={setTempPassword}
                    placeholder="e.g. Password123!"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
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
              ) : null}

              <View style={{ gap: 4 }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Resolution Note (optional)
                </Text>
                <TextInput
                  value={resolutionNote}
                  onChangeText={setResolutionNote}
                  placeholder="e.g. Verified with School Head and shared temporary password"
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      minHeight: 68,
                      textAlignVertical: 'top',
                    },
                  ]}
                />
              </View>

              <Pressable
                disabled={resolving}
                onPress={() => void handleConfirmResolve()}
                style={[styles.redBtn, styles.fullWidthBtn, { opacity: resolving ? 0.65 : 1 }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                  {resolving
                    ? 'Saving...'
                    : activeRequest.requestType === 'PASSWORD_RESET'
                      ? 'Confirm & Reset Password'
                      : 'Mark Ticket Resolved'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>

      {/* CREATE TICKET MODAL */}
      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCreateOpen(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Create Support Ticket
                </Text>
                <Pressable onPress={() => setCreateOpen(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {createError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{createError}</Text>
              ) : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Select School
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillsRow}
              >
                {(schools ?? []).map((s) => {
                  const active = createSchoolId === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => setCreateSchoolId(s.id)}
                      style={[
                        styles.filterPill,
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
                        {s.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Ticket Type
              </Text>
              <View style={styles.rowGap}>
                {(
                  [
                    { key: 'SUPPORT_ISSUE', label: 'Staff Issue' },
                    { key: 'PASSWORD_RESET', label: 'Password Reset' },
                  ] as const
                ).map((t) => {
                  const active = createType === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => setCreateType(t.key)}
                      style={[
                        styles.filterPill,
                        styles.flexCenter,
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
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={createRequester}
                onChangeText={setCreateRequester}
                placeholder="Staff Phone, Username, or Name (optional)"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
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
                value={createSubject}
                onChangeText={setCreateSubject}
                placeholder="Issue Subject (e.g. Bursar phone change request)"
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
                value={createDesc}
                onChangeText={setCreateDesc}
                placeholder="Description / details (optional)"
                placeholderTextColor={colors.textSecondary}
                multiline
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    minHeight: 72,
                    textAlignVertical: 'top',
                  },
                ]}
              />

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Priority</Text>
              <View style={styles.rowGap}>
                {PRIORITIES.map((p) => {
                  const active = createPriority === p;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setCreatePriority(p)}
                      style={[
                        styles.filterPill,
                        styles.flexCenter,
                        {
                          backgroundColor: active ? '#DC2626' : colors.background,
                          borderColor: active ? '#DC2626' : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillSmallText,
                          { color: active ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                disabled={creating}
                onPress={() => void handleCreateTicket()}
                style={[styles.redBtn, styles.fullWidthBtn, { opacity: creating ? 0.65 : 1 }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                  {creating ? 'Creating Ticket...' : 'Submit Ticket'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  flex: { flex: 1 },
  flexCenter: { flex: 1, alignItems: 'center' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 6,
  },
  redBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  fullWidthBtn: {
    paddingVertical: SPACING.md,
    marginTop: 4,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 3,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: 8,
  },
  badgesWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  schoolPill: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typePill: {
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillSmallText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: 4,
  },
  resolvedFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  schoolOption: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
});
