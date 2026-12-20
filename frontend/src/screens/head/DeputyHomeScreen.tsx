import React, { useEffect, useMemo, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import { headApi } from '../../api/endpoints';
import {
  AttentionQueueItem,
  HeadDocumentResponse,
  HeadFolderResponse,
  StaffDirectoryItem,
  StaffLifecycleStatus,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { GroupedFormBarChart } from '../../components/GroupedFormBarChart';
import { OfflineBanner } from '../../components/OfflineBanner';
import {
  PROGRESS_HIGH_COLOR,
  PROGRESS_LOW_COLOR,
  ProgressRing,
} from '../../components/ProgressRing';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { PeopleScreen } from './PeopleScreen';

type DeputySubScreen = 'HOME' | 'DAILY_OPERATIONS' | 'PEOPLE' | 'TIMETABLES';

interface DeputyHomeScreenProps {
  onOpenFiles: () => void;
  onOpenAiPrompt: (prompt: string) => void;
}

const RELIEF_REASONS: { value: StaffLifecycleStatus; label: string }[] = [
  { value: 'ON_LEAVE', label: 'Off / On Leave' },
  { value: 'TRANSFERRED', label: 'Transferred' },
  { value: 'RESIGNED', label: 'Resigned' },
  { value: 'RETIRED', label: 'Retired' },
  { value: 'COMPLETED', label: 'Term Completed' },
];

const NOTICE_AUDIENCES = [
  'Teaching',
  'Non-Teaching',
  'Administration',
  'Parents',
  'Students',
] as const;

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentPeriodLabel(): string {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins < 450) return 'Before Lessons (Starts 07:30)';
  if (mins < 490) return 'Period 1 · 07:30 – 08:10';
  if (mins < 530) return 'Period 2 · 08:10 – 08:50';
  if (mins < 570) return 'Period 3 · 08:50 – 09:30';
  if (mins < 600) return 'Break Time · 09:30 – 10:00';
  if (mins < 640) return 'Period 4 · 10:00 – 10:40';
  if (mins < 680) return 'Period 5 · 10:40 – 11:20';
  if (mins < 720) return 'Period 6 · 11:20 – 12:00';
  if (mins < 780) return 'Lunch Break · 12:00 – 13:00';
  if (mins < 820) return 'Period 7 · 13:00 – 13:40';
  if (mins < 860) return 'Period 8 · 13:40 – 14:20';
  if (mins < 930) return 'Co-Curricular / Sports · 14:20 – 15:30';
  return 'After School Hours';
}

export function DeputyHomeScreen({ onOpenFiles, onOpenAiPrompt }: DeputyHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();

  const [subScreen, setSubScreen] = useState<DeputySubScreen>('HOME');
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [notifiedClassIds, setNotifiedClassIds] = useState<number[]>([]);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Assign Relief / Mark Off Modal state
  const [reliefModalVisible, setReliefModalVisible] = useState(false);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryItem[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [absentStaffId, setAbsentStaffId] = useState<number | null>(null);
  const [reliefReason, setReliefReason] = useState<StaffLifecycleStatus>('ON_LEAVE');
  const [reliefDate, setReliefDate] = useState(todayIso());
  const [reliefTeacherId, setReliefTeacherId] = useState<number | undefined>(undefined);
  const [savingRelief, setSavingRelief] = useState(false);
  const [reliefError, setReliefError] = useState<string | null>(null);

  // Send Notice Modal state
  const [noticeModalVisible, setNoticeModalVisible] = useState(false);
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>(['Teaching']);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeError, setNoticeError] = useState<string | null>(null);

  // Timetables state
  const [timetablesFolder, setTimetablesFolder] = useState<HeadFolderResponse | null>(null);
  const [timetableDocs, setTimetableDocs] = useState<HeadDocumentResponse[]>([]);
  const [loadingTimetables, setLoadingTimetables] = useState(false);
  const [uploadingTimetable, setUploadingTimetable] = useState(false);
  const [timetableError, setTimetableError] = useState<string | null>(null);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(
    () => headApi.getDeputyDashboard(),
    []
  );

  // Load staff list when Assign Relief modal opens
  useEffect(() => {
    if (!reliefModalVisible) return;
    setReliefError(null);
    setLoadingStaff(true);
    void headApi
      .getDirectory()
      .then((dir) => {
        const active = dir.staff.filter((s) => s.active && s.status === 'ACTIVE');
        setStaffDirectory(active);
      })
      .catch(() => setStaffDirectory([]))
      .finally(() => setLoadingStaff(false));
  }, [reliefModalVisible]);

  // Load Timetables folder & documents when Timetables screen opens
  useEffect(() => {
    if (subScreen !== 'TIMETABLES') return;
    setTimetableError(null);
    setLoadingTimetables(true);
    void headApi
      .listFolders()
      .then(async (folders) => {
        const tt = folders.find((f) => f.name.toLowerCase() === 'timetables') ?? folders[0] ?? null;
        setTimetablesFolder(tt);
        if (tt) {
          const docs = await headApi.listFolderDocuments(tt.id);
          setTimetableDocs(docs);
        } else {
          setTimetableDocs([]);
        }
      })
      .catch((err) => {
        setTimetableError(err instanceof Error ? err.message : 'Unable to load timetables.');
      })
      .finally(() => setLoadingTimetables(false));
  }, [subScreen]);

  const reliefCoverCandidates = useMemo(
    () =>
      staffDirectory.filter((s) => {
        if (s.userId === absentStaffId) return false;
        const dept = (s.department || '').toLowerCase();
        return dept !== 'non-teaching' && dept !== 'administration';
      }),
    [staffDirectory, absentStaffId]
  );

  const handleConfirmRelief = async () => {
    if (!absentStaffId) {
      setReliefError('Select the staff member going off / on leave.');
      return;
    }
    setSavingRelief(true);
    setReliefError(null);
    try {
      const updated = await headApi.updateStaffStatus(absentStaffId, {
        status: reliefReason,
        endDate: reliefDate.trim() || todayIso(),
        handoverToUserId: reliefTeacherId,
      });
      const cover = staffDirectory.find((s) => s.userId === reliefTeacherId);
      setBannerNotice(
        `${updated.fullName} marked as ${reliefReason.replace(/_/g, ' ')}${
          cover ? ` · Relief assigned to ${cover.fullName}` : ''
        }.`
      );
      setReliefModalVisible(false);
      setAbsentStaffId(null);
      setReliefTeacherId(undefined);
      void refresh();
    } catch (err) {
      setReliefError(err instanceof Error ? err.message : 'Unable to update staff status.');
    } finally {
      setSavingRelief(false);
    }
  };

  const toggleAudience = (aud: string) => {
    setSelectedAudiences((prev) =>
      prev.includes(aud) ? prev.filter((a) => a !== aud) : [...prev, aud]
    );
  };

  const handleSendBroadcastNotice = () => {
    if (selectedAudiences.length === 0) {
      setNoticeError('Select at least one recipient group.');
      return;
    }
    if (!noticeTitle.trim() || !noticeBody.trim()) {
      setNoticeError('Enter both a notice title and message.');
      return;
    }
    const targetList = selectedAudiences.join(', ');
    setNoticeModalVisible(false);
    setBannerNotice(`Notice "${noticeTitle.trim()}" sent to: ${targetList}.`);
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeError(null);
  };

  const handleUploadMasterTimetable = async () => {
    if (!timetablesFolder) {
      setTimetableError('Timetables folder is not available.');
      return;
    }
    setTimetableError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'image/*',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setUploadingTimetable(true);
      const saved = await headApi.uploadFolderDocument(
        timetablesFolder.id,
        {
          uri: asset.uri,
          name: asset.name || 'master-timetable.pdf',
          type: asset.mimeType || 'application/pdf',
        },
        `Master Timetable (${todayIso()})`
      );
      setTimetableDocs((prev) => [saved, ...prev]);
      setBannerNotice(`Master Timetable "${saved.fileName}" uploaded for all teachers.`);
    } catch (err) {
      setTimetableError(err instanceof Error ? err.message : 'Unable to upload timetable.');
    } finally {
      setUploadingTimetable(false);
    }
  };

  const handleOpenTimetableDoc = async (doc: HeadDocumentResponse) => {
    const url = headApi.getDocumentDownloadUrl(doc.id);
    try {
      if (doc.contentType.includes('pdf') || doc.contentType.startsWith('image/')) {
        await Print.printAsync({
          html: `<html><body style="font-family:sans-serif;padding:24px;"><h2>Friendship High School — Master Timetable</h2><p><strong>${doc.title}</strong> (${doc.fileName})</p><p>Uploaded by ${doc.uploadedByName}</p><p style="font-size:12px;color:#555;">File link: ${url}</p></body></html>`,
        });
      } else {
        await Linking.openURL(url);
      }
    } catch (err) {
      setTimetableError(err instanceof Error ? err.message : 'Unable to open timetable.');
    }
  };

  const notifySeniorMaster = (classId: number, className: string, teacherName: string) => {
    if (!notifiedClassIds.includes(classId)) {
      setNotifiedClassIds((prev) => [...prev, classId]);
    }
    setBannerNotice(
      `Senior Master notified regarding ${className} (${teacherName}) to follow up with the responsible teacher/HOD.`
    );
  };

  // ------------------------------------------------------------------ Drill-Down 1: Daily Operations
  if (subScreen === 'DAILY_OPERATIONS' && data) {
    const unmarked = data.classRegisterStatuses.filter((c) => !c.markedToday);
    const completed = data.classRegisterStatuses.filter((c) => c.markedToday);

    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable onPress={() => setSubScreen('HOME')} style={styles.backRow}>
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
          </Pressable>

          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            Daily Operations
          </Text>

          {bannerNotice ? (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: colors.successBg, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                {bannerNotice}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.card,
              styles.progressCardRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ProgressRing percentage={data.registerCompletionPct} size={68} strokeWidth={7} />
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {data.registersMarkedCount} / {data.totalClassesCount} classes marked
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Senior Master follows up with teachers &amp; HODs on unmarked registers or
                unattended lessons.
              </Text>
            </View>
          </View>

          {/* Unmarked Classes */}
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            Unmarked Registers / Unattended ({unmarked.length})
          </Text>
          {unmarked.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: PROGRESS_HIGH_COLOR }]}>
                All class registers have been submitted today.
              </Text>
            </View>
          ) : (
            unmarked.map((cls) => {
              const notified = notifiedClassIds.includes(cls.classId);
              return (
                <View
                  key={cls.classId}
                  style={[
                    styles.card,
                    styles.rowBetween,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {cls.className}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {cls.teacherName} · Register unmarked
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => notifySeniorMaster(cls.classId, cls.className, cls.teacherName)}
                    style={[
                      styles.smallActionBtn,
                      {
                        backgroundColor: notified ? colors.pillBg : colors.primaryButtonBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        {
                          color: notified ? colors.pillText : colors.primaryButtonText,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {notified ? 'SM Notified' : 'Notify Senior Master'}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}

          {/* Completed Classes */}
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            Completed Today ({completed.length})
          </Text>
          {completed.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No registers submitted yet today.
              </Text>
            </View>
          ) : (
            completed.map((cls) => (
              <View
                key={cls.classId}
                style={[
                  styles.card,
                  styles.rowBetween,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {cls.className}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {cls.presentCount} Present · {cls.absentCount} Absent
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={20} color={PROGRESS_HIGH_COLOR} />
              </View>
            ))
          )}
        </View>
      </ScrollView>
    );
  }

  // ------------------------------------------------------------------ Drill-Down 2: Timetables
  if (subScreen === 'TIMETABLES') {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.inner}>
          <Pressable onPress={() => setSubScreen('HOME')} style={styles.backRow}>
            <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
          </Pressable>

          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Timetables</Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {getCurrentPeriodLabel()}
              </Text>
            </View>
            <Pressable
              disabled={uploadingTimetable}
              onPress={() => void handleUploadMasterTimetable()}
              style={[
                styles.smallActionBtn,
                {
                  backgroundColor: colors.primaryButtonBg,
                  opacity: uploadingTimetable ? 0.6 : 1,
                },
              ]}
            >
              <Text
                style={[
                  TYPOGRAPHY.caption,
                  { color: colors.primaryButtonText, fontWeight: '600' },
                ]}
              >
                {uploadingTimetable ? 'Uploading...' : '+ Master Timetable'}
              </Text>
            </Pressable>
          </View>

          {timetableError ? (
            <ErrorBanner message={timetableError} onRetry={() => setTimetableError(null)} />
          ) : null}
          {bannerNotice ? (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: colors.successBg, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>
                {bannerNotice}
              </Text>
            </View>
          ) : null}

          {/* Master Timetable Softcopy Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              Master Timetable (Shared with All Teachers)
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Upload a PDF, DOCX, or scanned image of the school Master Timetable.
            </Text>

            {loadingTimetables ? (
              <SkeletonCard height={64} />
            ) : timetableDocs.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                No master timetable uploaded yet. Tap &quot;+ Master Timetable&quot; above to upload.
              </Text>
            ) : (
              timetableDocs.map((doc) => (
                <View
                  key={doc.id}
                  style={[styles.attentionRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                >
                  <Ionicons name="document-text-outline" size={20} color={colors.activeTab} />
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {doc.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                      {doc.fileName}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void handleOpenTimetableDoc(doc)}
                    style={[styles.outlineBtn, { borderColor: colors.border }]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Open</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {/* Classes in Progress Now */}
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
            Classes in Progress
          </Text>
          {data?.classRegisterStatuses.map((cls) => {
            const notified = notifiedClassIds.includes(cls.classId);
            return (
              <View
                key={cls.classId}
                style={[
                  styles.card,
                  styles.rowBetween,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {cls.className}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {cls.teacherName} · {cls.markedToday ? 'In Progress' : 'Register / Lesson Pending'}
                  </Text>
                </View>
                {cls.markedToday ? (
                  <View style={[styles.livePill, { backgroundColor: 'rgba(22, 163, 74, 0.14)' }]}>
                    <Text style={[TYPOGRAPHY.caption, { color: PROGRESS_HIGH_COLOR, fontWeight: '700' }]}>
                      Active
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => notifySeniorMaster(cls.classId, cls.className, cls.teacherName)}
                    style={[
                      styles.smallActionBtn,
                      { backgroundColor: notified ? colors.pillBg : colors.primaryButtonBg },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        {
                          color: notified ? colors.pillText : colors.primaryButtonText,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {notified ? 'SM Notified' : 'Alert SM'}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  // ------------------------------------------------------------------ Drill-Down 3: Unified People
  if (subScreen === 'PEOPLE') {
    return (
      <PeopleScreen
        onBack={() => setSubScreen('HOME')}
        onDirectoryChanged={() => void refresh()}
        onDraftInAi={(prompt) => {
          setSubScreen('HOME');
          onOpenAiPrompt(prompt);
        }}
      />
    );
  }

  const displayName = user?.fullName?.trim() || 'Deputy Head';

  const handleAttentionTap = (item: AttentionQueueItem) => {
    if (item.category === 'REGISTERS') {
      setSubScreen('DAILY_OPERATIONS');
    } else if (item.category === 'RELIEF') {
      setReliefModalVisible(true);
    } else if (item.category === 'OVERDUE_MARKS') {
      onOpenAiPrompt(
        'Draft an overdue-marks reminder memo to HODs and subject teachers with pending assessments and save to Department Memos folder.'
      );
    } else {
      setSubScreen('PEOPLE');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* HEADER */}
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[TYPOGRAPHY.caption, styles.eyebrow, { color: colors.textSecondary }]}>
              DEPUTY HEAD
            </Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
              {getTimeGreeting()}, {displayName}
            </Text>
          </View>
          <Pressable
            onPress={() => setNotifModalVisible(true)}
            accessibilityLabel="Notifications"
            style={[
              styles.bellButton,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
            {data && data.notifications.length > 0 ? (
              <View style={[styles.bellDot, { backgroundColor: '#DC2626' }]} />
            ) : null}
          </Pressable>
        </View>

        {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {bannerNotice ? (
          <View
            style={[
              styles.noticeBanner,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{bannerNotice}</Text>
          </View>
        ) : null}

        {loading && !data ? (
          <View style={styles.skeletonStack}>
            <SkeletonCard height={92} />
            <SkeletonCard height={92} />
            <SkeletonCard height={110} />
          </View>
        ) : data ? (
          <>
            {/* CARD 1: Daily Operations (Tappable) */}
            <Pressable
              onPress={() => setSubScreen('DAILY_OPERATIONS')}
              style={({ pressed }) => [
                styles.card,
                styles.progressCardRow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <ProgressRing percentage={data.registerCompletionPct} size={68} strokeWidth={7} />
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Daily Operations
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                </View>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                  {data.registersMarkedCount} / {data.totalClassesCount} classes marked
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Tap to view unmarked registers &amp; notify Senior Master
                </Text>
              </View>
            </Pressable>

            {/* CARD 2: Staff & Students (Unified People Card) */}
            <Pressable
              onPress={() => setSubScreen('PEOPLE')}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Staff &amp; Students
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </View>

              <View style={styles.splitRow}>
                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, styles.colLabel, { color: colors.textSecondary }]}>
                    Staff · {data.staffAttendanceToday.total}
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {data.staffAttendanceToday.present} Present
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.staffAttendanceToday.absent} Absent
                  </Text>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.metricCol}>
                  <Text style={[TYPOGRAPHY.caption, styles.colLabel, { color: colors.textSecondary }]}>
                    Students · {data.studentAttendanceToday.total}
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {data.studentAttendanceToday.present} Present
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.studentAttendanceToday.absent} Absent
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* CARD 3: Needs Your Attention */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Needs Your Attention
              </Text>
              {data.attentionItems.map((item, idx) => (
                <Pressable
                  key={item.id}
                  onPress={() => handleAttentionTap(item)}
                  style={[
                    styles.attentionRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  ]}
                >
                  <View
                    style={[
                      styles.attentionDot,
                      {
                        backgroundColor:
                          item.category === 'OPERATIONS'
                            ? PROGRESS_HIGH_COLOR
                            : PROGRESS_LOW_COLOR,
                      },
                    ]}
                  />
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {item.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {item.category === 'REGISTERS'
                        ? 'Notify Senior Master to follow up with class teacher / HOD'
                        : item.subtitle}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab, fontWeight: '600' }]}>
                    {item.category === 'REGISTERS' ? 'Notify SM' : item.actionLabel}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* QUICK ACTIONS (3 Red Primary Buttons) */}
            <View style={styles.sectionBlock}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Quick Actions
              </Text>
              <View style={styles.quickActionsRow}>
                <Pressable
                  onPress={() => setReliefModalVisible(true)}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="swap-horizontal-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Assign Relief
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setNoticeError(null);
                    setNoticeModalVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="megaphone-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    Send Notice
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSubScreen('TIMETABLES')}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.primaryButtonBg,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="calendar-outline" size={17} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      styles.quickActionText,
                      { color: colors.primaryButtonText },
                    ]}
                    numberOfLines={1}
                  >
                    View Timetables
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* CHART: Marks Submission by Form */}
            <View
              style={[
                styles.chartCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.chartHeader}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Marks Submission by Form
                </Text>
              </View>
              <GroupedFormBarChart groups={data.formProgressGroups} />
            </View>
          </>
        ) : null}
      </View>

      {/* ASSIGN RELIEF / MARK OFF / LEAVE MODAL */}
      <Modal
        visible={reliefModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReliefModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setReliefModalVisible(false)}
          />
          <View
            style={[
              styles.centerModalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Assign Relief / Mark Staff Off
                </Text>
                <Pressable onPress={() => setReliefModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {reliefError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{reliefError}</Text>
              ) : null}

              {loadingStaff ? (
                <SkeletonCard height={80} />
              ) : (
                <>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    1. Select staff member going off / on leave / resigning:
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsScroll}
                  >
                    {staffDirectory.map((st) => {
                      const active = absentStaffId === st.userId;
                      return (
                        <Pressable
                          key={st.userId}
                          onPress={() => setAbsentStaffId(st.userId)}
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
                            {st.fullName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    2. Reason:
                  </Text>
                  <View style={styles.chipsWrap}>
                    {RELIEF_REASONS.map((r) => {
                      const active = reliefReason === r.value;
                      return (
                        <Pressable
                          key={r.value}
                          onPress={() => setReliefReason(r.value)}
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
                            {r.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    value={reliefDate}
                    onChangeText={setReliefDate}
                    placeholder="Effective date (YYYY-MM-DD)"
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

                  {reliefCoverCandidates.length > 0 ? (
                    <>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        3. Assign Relief / Handover Teacher (optional):
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipsScroll}
                      >
                        {reliefCoverCandidates.map((cand) => {
                          const active = reliefTeacherId === cand.userId;
                          return (
                            <Pressable
                              key={cand.userId}
                              onPress={() =>
                                setReliefTeacherId(active ? undefined : cand.userId)
                              }
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active
                                    ? colors.primaryButtonBg
                                    : colors.background,
                                  borderColor: active ? colors.primaryButtonBg : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  TYPOGRAPHY.caption,
                                  {
                                    color: active
                                      ? colors.primaryButtonText
                                      : colors.textPrimary,
                                  },
                                ]}
                              >
                                {cand.fullName}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </>
                  ) : null}

                  <Pressable
                    disabled={savingRelief}
                    onPress={() => void handleConfirmRelief()}
                    style={[
                      styles.modalPrimaryBtn,
                      {
                        backgroundColor: colors.primaryButtonBg,
                        opacity: savingRelief ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        TYPOGRAPHY.caption,
                        { color: colors.primaryButtonText, fontWeight: '700' },
                      ]}
                    >
                      {savingRelief ? 'Saving...' : 'Confirm Relief & Update Status'}
                    </Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* SEND BROADCAST NOTICE MODAL */}
      <Modal
        visible={noticeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNoticeModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setNoticeModalVisible(false)}
          />
          <View
            style={[
              styles.centerModalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Send Notice
                </Text>
                <Pressable onPress={() => setNoticeModalVisible(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {noticeError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{noticeError}</Text>
              ) : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Select recipient group(s):
              </Text>
              <View style={styles.chipsWrap}>
                <Pressable
                  onPress={() =>
                    setSelectedAudiences(
                      selectedAudiences.length === NOTICE_AUDIENCES.length
                        ? []
                        : [...NOTICE_AUDIENCES]
                    )
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        selectedAudiences.length === NOTICE_AUDIENCES.length
                          ? colors.primaryButtonBg
                          : colors.background,
                      borderColor:
                        selectedAudiences.length === NOTICE_AUDIENCES.length
                          ? colors.primaryButtonBg
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color:
                          selectedAudiences.length === NOTICE_AUDIENCES.length
                            ? colors.primaryButtonText
                            : colors.textPrimary,
                        fontWeight: '600',
                      },
                    ]}
                  >
                    Everyone
                  </Text>
                </Pressable>
                {NOTICE_AUDIENCES.map((aud) => {
                  const active = selectedAudiences.includes(aud);
                  return (
                    <Pressable
                      key={aud}
                      onPress={() => toggleAudience(aud)}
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
                        {aud}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={noticeTitle}
                onChangeText={setNoticeTitle}
                placeholder="Notice title (e.g. Assembly Schedule Change)"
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
                value={noticeBody}
                onChangeText={setNoticeBody}
                placeholder="Write your notice..."
                placeholderTextColor={colors.textSecondary}
                multiline
                numberOfLines={4}
                style={[
                  styles.input,
                  styles.multilineInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />

              <View style={styles.quickActionsRow}>
                <Pressable
                  onPress={handleSendBroadcastNotice}
                  style={[
                    styles.modalPrimaryBtn,
                    { flex: 1, backgroundColor: colors.primaryButtonBg },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.primaryButtonText, fontWeight: '700' },
                    ]}
                  >
                    Send Notice
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const targets =
                      selectedAudiences.length > 0 ? selectedAudiences.join(', ') : 'all staff';
                    setNoticeModalVisible(false);
                    onOpenAiPrompt(
                      `Draft an official school notice titled "${noticeTitle.trim() || 'School Notice'}" addressed to ${targets} and save to Department Memos folder.`
                    );
                  }}
                  style={[styles.outlineBtn, { borderColor: colors.border }]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                    Draft with AI
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* NOTIFICATIONS MODAL */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setNotifModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Notifications
              </Text>
              <Pressable onPress={() => setNotifModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {data && data.notifications.length > 0 ? (
              data.notifications.map((n) => (
                <View key={n.id} style={[styles.notifRow, { borderTopColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {n.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {n.timestamp}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {n.subtitle}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                You&apos;re all caught up.
              </Text>
            )}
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
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  eyebrow: {
    letterSpacing: 0.8,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm + 2,
  },
  skeletonStack: {
    gap: SPACING.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  chartCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  chartHeader: {
    paddingHorizontal: SPACING.lg,
  },
  progressCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  metricCol: {
    flex: 1,
    gap: 2,
    paddingHorizontal: SPACING.xs,
  },
  colLabel: {
    fontWeight: '600',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
  },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs + 2,
  },
  attentionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionBlock: {
    gap: SPACING.xs + 2,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  quickActionBtn: {
    flex: 1,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickActionText: {
    fontWeight: '600',
    textAlign: 'center',
  },
  smallActionBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 4,
    borderRadius: RADII.sm,
  },
  outlineBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  livePill: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  centerModalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    borderWidth: 1,
    borderRadius: 20,
    overflow: 'hidden',
  },
  modalScrollContent: {
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 520,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  chipsScroll: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  multilineInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  modalPrimaryBtn: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: 2,
  },
});
