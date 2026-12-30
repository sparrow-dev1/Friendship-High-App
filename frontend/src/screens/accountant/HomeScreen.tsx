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
import { accountantApi } from '../../api/endpoints';
import { ReceiptPopResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { formatGreetingName } from '../../utils/nameUtils';
import { printReceiptPopPdf } from './popPdf';

interface AccountantHomeScreenProps {
  onOpenPayments: (initialStatus?: 'PAID' | 'OWING', openRecordModal?: boolean) => void;
  onSendReminderAi: (prompt: string) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function fmtMoney(currency: string, val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${currency} ${safe.toFixed(2)}`;
}

export function AccountantHomeScreen({
  onOpenPayments,
  onSendReminderAi,
}: AccountantHomeScreenProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [popModal, setPopModal] = useState<ReceiptPopResponse | null>(null);
  const [loadingPop, setLoadingPop] = useState(false);
  const [printingPop, setPrintingPop] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useApi(
    () => accountantApi.getOverview(),
    [],
    'accountant-overview'
  );

  const staffName = formatGreetingName(data?.staffName || user?.fullName, 'Accountant');

  const handleViewPop = async (receiptId: number | null) => {
    if (!receiptId) {
      setNotice('No receipt linked to this payment yet.');
      return;
    }
    setLoadingPop(true);
    try {
      const pop = await accountantApi.getReceiptPop(receiptId);
      setPopModal(pop);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load POP.');
    } finally {
      setLoadingPop(false);
    }
  };

  const handlePrintPop = async () => {
    if (!popModal) return;
    setPrintingPop(true);
    try {
      await printReceiptPopPdf(popModal);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to print POP PDF.');
    } finally {
      setPrintingPop(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[styles.roleLabel, { color: colors.textSecondary }]}>ACCOUNTANT</Text>
            <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {getTimeGreeting()}, {staffName}
            </Text>
          </View>
          <Pressable
            onPress={() => setNotifOpen(true)}
            style={[styles.bellBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
            {(data?.notifications.length ?? 0) > 0 ? (
              <View style={[styles.bellDot, { backgroundColor: colors.primaryColor }]} />
            ) : null}
          </Pressable>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        {notice ? (
          <View
            style={[
              styles.noticeBanner,
              { backgroundColor: colors.successBg, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{notice}</Text>
          </View>
        ) : null}

        {loading && !data ? (
          <>
            <SkeletonCard height={110} />
            <SkeletonCard height={95} />
            <SkeletonCard height={140} />
          </>
        ) : data ? (
          <>
            {/* CARD 1: Collections Today (Isolated USD & ZiG) */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Collections Today
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {data.termName}
                </Text>
              </View>
              <View style={styles.splitRow}>
                <View style={styles.flex}>
                  <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>USD</Text>
                  <Text style={[styles.bigAmount, { color: '#16A34A' }]}>
                    {fmtMoney('USD', data.usdToday.totalCollected)}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.usdToday.paymentCount} payment(s)
                  </Text>
                </View>
                <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />
                <View style={styles.flex}>
                  <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>ZiG</Text>
                  <Text style={[styles.bigAmount, { color: '#16A34A' }]}>
                    {fmtMoney('ZiG', data.zigToday.totalCollected)}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {data.zigToday.paymentCount} payment(s)
                  </Text>
                </View>
              </View>
            </View>

            {/* CARD 2: Fee Status (Cleared vs Owing) */}
            <Pressable
              onPress={() => onOpenPayments('OWING')}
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
                  Fee Status
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
              </View>
              <View style={styles.splitRow}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Cleared</Text>
                  <Text style={[styles.bigAmount, { color: '#16A34A' }]}>
                    {data.clearedStudentsCount}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Students paid in full
                  </Text>
                </View>
                <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Owing</Text>
                  <Text style={[styles.bigAmount, { color: '#EA580C' }]}>
                    {data.owingStudentsCount}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Students with balance
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* 3 RED QUICK ACTIONS */}
            <View style={styles.quickRow}>
              <Pressable
                onPress={() => onOpenPayments('OWING', true)}
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.primaryButtonText} />
                <Text style={[styles.quickBtnText, { color: colors.primaryButtonText }]} numberOfLines={1}>
                  Record Payment
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const firstReceipt = data.newPayments.find((p) => p.receiptId != null);
                  if (firstReceipt?.receiptId) {
                    void handleViewPop(firstReceipt.receiptId);
                  } else {
                    onOpenPayments('PAID');
                  }
                }}
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="receipt-outline" size={18} color={colors.primaryButtonText} />
                <Text style={[styles.quickBtnText, { color: colors.primaryButtonText }]} numberOfLines={1}>
                  Issue POP
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  onSendReminderAi(
                    'Draft a polite school fee balance reminder notice for parents with outstanding USD or ZiG balances for this term.'
                  )
                }
                style={[styles.quickBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="megaphone-outline" size={18} color={colors.primaryButtonText} />
                <Text style={[styles.quickBtnText, { color: colors.primaryButtonText }]} numberOfLines={1}>
                  Send Reminder
                </Text>
              </Pressable>
            </View>

            {/* CARD 3: New Payments Live Feed */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  New Payments
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {data.newPayments.length} recent
                </Text>
              </View>

              {data.newPayments.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No verified payments recorded yet. Paynow POPs and manual deposits will appear here live.
                </Text>
              ) : (
                data.newPayments.slice(0, 6).map((p, idx) => (
                  <View
                    key={p.paymentId}
                    style={[
                      styles.paymentRow,
                      { borderTopColor: colors.border, borderTopWidth: idx === 0 ? 0 : 1 },
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                        {p.studentFullName} · {fmtMoney(p.currency, p.amount)}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {p.className} · {p.paymentMethod}
                        {p.receiptNumber ? ` · ${p.receiptNumber}` : ''}
                      </Text>
                    </View>
                    <Pressable
                      disabled={loadingPop}
                      onPress={() => void handleViewPop(p.receiptId)}
                      style={[
                        styles.popBtn,
                        { backgroundColor: colors.background, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.popBtnText, { color: colors.textPrimary }]}>
                        View POP
                      </Text>
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </View>

      {/* POP VIEWER + PDF PRINT MODAL */}
      <Modal
        visible={popModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPopModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPopModal(null)} />
          {popModal ? (
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Proof of Payment · {popModal.receiptNumber}
                </Text>
                <Pressable onPress={() => setPopModal(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <View
                style={[
                  styles.popBox,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.bigAmount, { color: '#16A34A' }]}>
                  {fmtMoney(popModal.currency, popModal.amount)}
                </Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                  {popModal.studentFullName} ({popModal.admissionNumber})
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {popModal.className} · {popModal.termName}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Method: {popModal.paymentMethod} · Ref: {popModal.reference ?? popModal.receiptNumber}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Issued by: {popModal.issuedByName}
                </Text>
              </View>
              <Pressable
                disabled={printingPop}
                onPress={() => void handlePrintPop()}
                style={[styles.primaryFullBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Ionicons name="print-outline" size={18} color={colors.primaryButtonText} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {printingPop ? 'Preparing PDF...' : 'Download / Print POP (PDF)'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* NOTIFICATIONS MODAL */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setNotifOpen(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Payment Alerts &amp; POPs
              </Text>
              <Pressable onPress={() => setNotifOpen(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
              {!data || data.notifications.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No payment alerts yet.
                </Text>
              ) : (
                data.notifications.map((n) => (
                  <View
                    key={n.id}
                    style={[
                      styles.popBox,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                      {n.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {n.message}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  flex: { flex: 1 },
  roleLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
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
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  verticalDivider: {
    width: 1,
    height: 46,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  bigAmount: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: RADII.md,
    gap: 4,
  },
  quickBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  paymentRow: {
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
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
    gap: 12,
  },
  popBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 5,
  },
  primaryFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
});
