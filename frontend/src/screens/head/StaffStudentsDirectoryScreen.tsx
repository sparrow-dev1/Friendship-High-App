import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { headApi } from '../../api/endpoints';
import { StaffDirectoryItem, StudentDirectoryItem } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { AddStaffModal, AddStudentModal } from './HeadQuickAddModals';

interface StaffStudentsDirectoryScreenProps {
  onBack: () => void;
  onDirectoryChanged?: () => void;
}

export function StaffStudentsDirectoryScreen({
  onBack,
  onDirectoryChanged,
}: StaffStudentsDirectoryScreenProps) {
  const { colors } = useTheme();
  const [segment, setSegment] = useState<'STAFF' | 'STUDENTS'>('STAFF');
  const [selectedStaff, setSelectedStaff] = useState<StaffDirectoryItem | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentDirectoryItem | null>(null);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(() => headApi.getDirectory(), []);

  const handleCreated = (msg: string) => {
    setNotice(msg);
    void refresh();
    onDirectoryChanged?.();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Pressable onPress={onBack} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
        </Pressable>

        <View style={styles.headerBlock}>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
            Staff &amp; Students
          </Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            Tap any person to inspect their full profile, performance, and attendance.
          </Text>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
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

        {/* Red Action Buttons */}
        <View style={styles.row}>
          <Pressable
            onPress={() => setAddStudentOpen(true)}
            style={[
              styles.primaryBtn,
              styles.flexCenter,
              { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Ionicons name="person-add-outline" size={16} color={colors.primaryButtonText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
              Add New Student
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setAddStaffOpen(true)}
            style={[
              styles.primaryBtn,
              styles.flexCenter,
              { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Ionicons name="briefcase-outline" size={16} color={colors.primaryButtonText} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
              Add New Staff
            </Text>
          </Pressable>
        </View>

        {/* Two Segments: Staff | Students */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => setSegment('STAFF')}
            style={[
              styles.segmentBtn,
              segment === 'STAFF' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: segment === 'STAFF' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '600',
                },
              ]}
            >
              Staff ({data?.staff.length ?? 0})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSegment('STUDENTS')}
            style={[
              styles.segmentBtn,
              segment === 'STUDENTS' && { backgroundColor: colors.primaryButtonBg },
            ]}
          >
            <Text
              style={[
                TYPOGRAPHY.caption,
                {
                  color: segment === 'STUDENTS' ? colors.primaryButtonText : colors.textPrimary,
                  fontWeight: '600',
                },
              ]}
            >
              Students ({data?.students.length ?? 0})
            </Text>
          </Pressable>
        </View>

        {loading && !data ? (
          <SkeletonCard height={120} />
        ) : segment === 'STAFF' ? (
          !data || data.staff.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No staff records found"
              description="Tap Add New Staff to register a staff member."
            />
          ) : (
            <View style={styles.list}>
              {data.staff.map((staff) => (
                <Pressable
                  key={staff.userId}
                  onPress={() => setSelectedStaff(staff)}
                  style={({ pressed }) => [
                    styles.listRow,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {staff.ecNumber}
                    </Text>
                    <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                      {staff.fullName}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                </Pressable>
              ))}
            </View>
          )
        ) : !data || data.students.length === 0 ? (
          <EmptyState
            icon="school-outline"
            title="No student records found"
            description="Tap Add New Student to enrol a student."
          />
        ) : (
          <View style={styles.list}>
            {data.students.map((student) => (
              <Pressable
                key={student.studentId}
                onPress={() => setSelectedStudent(student)}
                style={({ pressed }) => [
                  styles.listRow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {student.studentCode}
                  </Text>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {student.fullName}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* Staff Detail Modal */}
      <Modal
        visible={Boolean(selectedStaff)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStaff(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedStaff(null)} />
          {selectedStaff ? (
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    EC NUMBER: {selectedStaff.ecNumber}
                  </Text>
                  <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                    {selectedStaff.fullName}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedStaff(null)}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </Pressable>
              </View>

              <DetailRow label="Department" value={selectedStaff.department} />
              <DetailRow
                label="Subject(s) Taught"
                value={
                  selectedStaff.subjects.length > 0
                    ? selectedStaff.subjects.join(', ')
                    : 'Not allocated yet'
                }
              />
              <DetailRow
                label="Assigned Classes"
                value={
                  selectedStaff.assignedClasses.length > 0
                    ? selectedStaff.assignedClasses.join(', ')
                    : 'Not allocated yet'
                }
              />
              <DetailRow label="Performance" value={`${selectedStaff.performancePct}%`} />
              <DetailRow label="Work Attendance" value={`${selectedStaff.workAttendancePct}%`} />
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Student Detail Modal */}
      <Modal
        visible={Boolean(selectedStudent)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedStudent(null)} />
          {selectedStudent ? (
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    STUDENT ID: {selectedStudent.studentCode}
                  </Text>
                  <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>
                    {selectedStudent.fullName}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedStudent(null)}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </Pressable>
              </View>

              <DetailRow label="Class / Form" value={selectedStudent.className} />
              <DetailRow label="Performance" value={`${selectedStudent.performancePct}%`} />
              <DetailRow label="Attendance" value={`${selectedStudent.attendancePct}%`} />
            </View>
          ) : null}
        </View>
      </Modal>

      <AddStudentModal
        visible={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        onCreated={handleCreated}
      />
      <AddStaffModal
        visible={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        onCreated={handleCreated}
      />
    </ScrollView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.xl,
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
  headerBlock: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  flexCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  primaryBtn: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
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
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  list: {
    gap: SPACING.sm,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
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
    gap: SPACING.sm,
  },
  detailRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: 2,
  },
});
