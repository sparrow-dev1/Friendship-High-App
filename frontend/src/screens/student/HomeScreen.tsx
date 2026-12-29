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
import { studentPaynowApi } from '../../api/endpoints';
import { PaymentReceiptItem } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface StudentHomeScreenProps {
  onPayFees: () => void;
}

function fmtMoney(currency: string, val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${currency} ${safe.toFixed(2)}`;
}

export function StudentHomeScreen({ onPayFees }: StudentHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [subjectsModalOpen, setSubjectsModalOpen] = useState(false);
  const [selectedPop, setSelectedPop] = useState<PaymentReceiptItem | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(
    () => studentPaynowApi.getOverview(),
    [],
    'student-overview'
  );

  const studentName = data?.studentFullName || user?.fullName || 'Student';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.headerBlock}>
          <Text style={[styles.roleLabel, { color: colors.textSecondary }]}>STUDENT / PARENT</Text>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            Good Morning, {studentName}
          </Text>
          {data ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {data.className} · {data.admissionNumber} · {data.termName}
            </Text>
          ) : null}
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {loading && !data ? (
          <>
            <SkeletonCard height={140} />
            <SkeletonCard height={100} />
            <SkeletonCard height={120} />
          </>
        ) : data ? (
          <>
            {/* CARD 1: Fee Balance (Isolated USD & ZiG) + Red Pay Fees (Paynow) Button */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Fee Balance
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  USD &amp; ZiG Isolated
                </Text>
              </View>

              <View style={styles.splitRow}>
                <View style={styles.flex}>
                  <Text style={[styles.currencyTitle, { color: colors.textSecondary }]}>USD</Text>
                  <Text style={[styles.dueAmount, { color: data.usdFees.balanceDue > 0 ? '#EA580C' : '#16A34A' }]}>
                    {fmtMoney('USD', data.usdFees.balanceDue)}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Due · Paid {fmtMoney('USD', data.usdFees.totalPaid)}
                  </Text>
                </View>

                <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />

                <View style={styles.flex}>
                  <Text style={[styles.currencyTitle, { color: colors.textSecondary }]}>ZiG</Text>
                  <Text style={[styles.dueAmount, { color: data.zigFees.balanceDue > 0 ? '#EA580C' : '#16A34A' }]}>
                    {fmtMoney('ZiG', data.zigFees.balanceDue)}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Due · Paid {fmtMoney('ZiG', data.zigFees.totalPaid)}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onPayFees}
                style={[styles.paynowBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="card-outline" size={18} color={colors.primaryButtonText} />
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: colors.primaryButtonText, fontWeight: '700' },
                  ]}
                >
                  Pay Fees (Paynow)
                </Text>
              </Pressable>
            </View>

            {/* CARD 2: Results & Attendance (Tappable for Subject Breakdown) */}
            <Pressable
              onPress={() => setSubjectsModalOpen(true)}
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
                  Results &amp; Attendance
                </Text>
                <View style={styles.tapHintRow}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Subjects
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </View>
              </View>

              <View style={styles.splitRow}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Term Average
                  </Text>
                  <Text
                    style={[
                      styles.bigStat,
                      { color: data.termAveragePct >= 50 ? '#16A34A' : '#EA580C' },
                    ]}
                  >
                    {data.termAveragePct}%
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.subjectMarks.length} subjects graded
                  </Text>
                </View>

                <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />

                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Attendance
                  </Text>
                  <Text
                    style={[
                      styles.bigStat,
                      { color: data.attendancePct >= 75 ? '#16A34A' : '#EA580C' },
                    ]}
                  >
                    {data.attendancePct}%
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.presentDays} / {data.totalDays} days present
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* CARD 3: Recent Payments & Alerts (with View POP) */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Recent Payments &amp; POPs
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {data.recentReceipts.length} records
                </Text>
              </View>

              {data.recentReceipts.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No fee payments recorded yet. Use Pay Fees (Paynow) above to pay online and receive an instant digital POP.
                </Text>
              ) : (
                data.recentReceipts.slice(0, 5).map((r, idx) => {
                  const isPaid = r.status === 'PAID';
                  return (
                    <View
                      key={`${r.reference}-${idx}`}
                      style={[
                        styles.receiptRow,
                        { borderTopColor: colors.border, borderTopWidth: idx === 0 ? 0 : 1 },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                          {fmtMoney(r.currency, r.amount)} · {r.paymentMethod}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          {r.receiptNumber ? `POP ${r.receiptNumber}` : r.reference} · {r.status}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setSelectedPop(r)}
                        style={[
                          styles.popBtn,
                          {
                            backgroundColor: isPaid ? '#DCFCE7' : colors.background,
                            borderColor: isPaid ? '#16A34A' : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.popBtnText,
                            { color: isPaid ? '#16A34A' : colors.textPrimary },
                          ]}
                        >
                          View POP
                        </Text>
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>
          </>
        ) : null}
      </View>

      {/* SUBJECT BREAKDOWN MODAL */}
      <Modal
        visible={subjectsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubjectsModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSubjectsModalOpen(false)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Subject Results Breakdown
              </Text>
              <Pressable onPress={() => setSubjectsModalOpen(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalScroll}>
              {!data || data.subjectMarks.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No subject marks have been recorded for this term yet.
                </Text>
              ) : (
                data.subjectMarks.map((s) => (
                  <View
                    key={s.subjectCode}
                    style={[
                      styles.subjectRow,
                      { borderColor: colors.border, backgroundColor: colors.background },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                        {s.subjectName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {s.subjectCode}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.subjectPct,
                        { color: s.averagePct >= 50 ? '#16A34A' : '#EA580C' },
                      ]}
                    >
                      {s.averagePct}% ({s.grade})
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* DIGITAL POP MODAL */}
      <Modal
        visible={selectedPop !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPop(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedPop(null)} />
          {selectedPop ? (
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Digital Proof of Payment
                </Text>
                <Pressable onPress={() => setSelectedPop(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <View
                style={[
                  styles.popSheet,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.popSchool, { color: colors.textPrimary }]}>
                  FRIENDSHIP HIGH SCHOOL
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Student: {studentName} ({data?.admissionNumber})
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Class: {data?.className}
                </Text>
                <Text style={[styles.popAmount, { color: '#16A34A' }]}>
                  {fmtMoney(selectedPop.currency, selectedPop.amount)}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                  Status: {selectedPop.status} · Method: {selectedPop.paymentMethod}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  POP / Receipt #: {selectedPop.receiptNumber ?? 'Awaiting Paynow Confirmation'}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Reference: {selectedPop.reference}
                </Text>
                {selectedPop.paynowReference ? (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Paynow Ref: {selectedPop.paynowReference}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => setSelectedPop(null)}
                style={[styles.paynowBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  Close
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </ScrollView>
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
  headerBlock: { gap: 2 },
  roleLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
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
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  verticalDivider: {
    width: 1,
    height: 48,
  },
  currencyTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  dueAmount: {
    fontSize: 19,
    fontWeight: '800',
    marginTop: 2,
  },
  bigStat: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 2,
  },
  tapHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  paynowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADII.md,
    marginTop: 4,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    gap: 8,
  },
  popBtn: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  popBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '82%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
    gap: 12,
  },
  modalScroll: {
    gap: 8,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
    gap: 8,
  },
  subjectPct: {
    fontSize: 15,
    fontWeight: '800',
  },
  popSheet: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
    gap: 6,
  },
  popSchool: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  popAmount: {
    fontSize: 22,
    fontWeight: '800',
    marginVertical: 4,
  },
});
