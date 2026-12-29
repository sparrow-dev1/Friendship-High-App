import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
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
import { studentPaynowApi } from '../../api/endpoints';
import {
  PaymentReceiptItem,
  PaynowInitiateResponse,
  PaynowMethod,
  PaynowStatusResponse,
} from '../../api/types';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

const METHODS: Array<{ key: PaynowMethod; label: string; isMobile: boolean }> = [
  { key: 'ECOCASH', label: 'EcoCash', isMobile: true },
  { key: 'ONEMONEY', label: 'OneMoney', isMobile: true },
  { key: 'INNBUCKS', label: 'InnBucks', isMobile: true },
  { key: 'ZIMSWITCH', label: 'Zimswitch', isMobile: false },
  { key: 'VISA_MASTERCARD', label: 'Visa / Card', isMobile: false },
];

function fmtMoney(currency: string, val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${currency} ${safe.toFixed(2)}`;
}

export function StudentFeesScreen() {
  const { colors } = useTheme();

  const { data, loading, refreshing, error, refresh } = useApi(
    () => studentPaynowApi.getOverview(),
    []
  );

  // Paynow form fields
  const [studentFullName, setStudentFullName] = useState('');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [classNameInput, setClassNameInput] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>('USD');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaynowMethod>('ECOCASH');
  const [phoneOrEmail, setPhoneOrEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeTx, setActiveTx] = useState<PaynowInitiateResponse | null>(null);
  const [liveStatus, setLiveStatus] = useState<PaynowStatusResponse | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [selectedPop, setSelectedPop] = useState<PaymentReceiptItem | null>(null);

  // Auto-fill student details from overview
  useEffect(() => {
    if (!data) return;
    if (!studentFullName && data.studentFullName) setStudentFullName(data.studentFullName);
    if (!studentIdInput && data.admissionNumber && data.admissionNumber !== 'UNLINKED') {
      setStudentIdInput(data.admissionNumber);
    }
    if (!classNameInput && data.className && data.className !== 'Not Enrolled') {
      setClassNameInput(data.className);
    }
  }, [data, studentFullName, studentIdInput, classNameInput]);

  // Poll Paynow status while PENDING
  useEffect(() => {
    if (!activeTx) return;
    const currentStatus = liveStatus?.status ?? activeTx.status;
    if (currentStatus !== 'PENDING') return;

    const timer = setInterval(() => {
      studentPaynowApi
        .getPaynowStatus(activeTx.reference)
        .then((res) => {
          setLiveStatus(res);
          if (res.status === 'PAID') {
            void refresh();
          }
        })
        .catch(() => {
          // ignore transient poll errors
        });
    }, 4500);

    return () => clearInterval(timer);
  }, [activeTx, liveStatus?.status, refresh]);

  const isMobileMethod = METHODS.find((m) => m.key === method)?.isMobile ?? true;

  const handlePaynowSubmit = async () => {
    if (!studentFullName.trim() || !studentIdInput.trim() || !classNameInput.trim()) {
      setFormError('Fill in student full name, Student ID, and Form/Class.');
      return;
    }
    const amt = Number(amountInput.trim());
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid payment amount greater than 0.');
      return;
    }
    if (!phoneOrEmail.trim()) {
      setFormError(
        isMobileMethod ? 'Enter your EcoCash/OneMoney/InnBucks mobile number.' : 'Enter your email address.'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setLiveStatus(null);
    try {
      const resp = await studentPaynowApi.initiatePaynow({
        studentFullName: studentFullName.trim(),
        studentId: studentIdInput.trim(),
        className: classNameInput.trim(),
        currency,
        amount: amt,
        phoneOrEmail: phoneOrEmail.trim(),
        method,
      });
      setActiveTx(resp);
      setAmountInput('');
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to initiate Paynow payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckStatusNow = async () => {
    if (!activeTx) return;
    setCheckingStatus(true);
    try {
      const res = await studentPaynowApi.getPaynowStatus(activeTx.reference);
      setLiveStatus(res);
      if (res.status === 'PAID') {
        await refresh();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to check payment status.');
    } finally {
      setCheckingStatus(false);
    }
  };

  const displayStatus = liveStatus?.status ?? activeTx?.status ?? null;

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
            Pay School Fees (Paynow)
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            USD and ZiG ledgers are kept strictly separate. Confirmed payments automatically update your balance and notify the Bursar &amp; Head.
          </Text>

          {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
          {formError ? (
            <View style={[styles.banner, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Text style={[TYPOGRAPHY.caption, { color: '#DC2626' }]}>{formError}</Text>
            </View>
          ) : null}

          {/* Live Payment Status Feedback Card */}
          {activeTx ? (
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor:
                    displayStatus === 'PAID'
                      ? '#DCFCE7'
                      : displayStatus === 'FAILED' || displayStatus === 'CANCELLED'
                        ? '#FEE2E2'
                        : colors.card,
                  borderColor:
                    displayStatus === 'PAID'
                      ? '#16A34A'
                      : displayStatus === 'FAILED' || displayStatus === 'CANCELLED'
                        ? '#DC2626'
                        : colors.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text
                  style={[
                    TYPOGRAPHY.sectionTitle,
                    {
                      color:
                        displayStatus === 'PAID'
                          ? '#16A34A'
                          : displayStatus === 'FAILED' || displayStatus === 'CANCELLED'
                            ? '#DC2626'
                            : colors.textPrimary,
                    },
                  ]}
                >
                  Payment {displayStatus}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {activeTx.reference}
                </Text>
              </View>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                {fmtMoney(activeTx.currency, activeTx.amount)} via {activeTx.method}
              </Text>
              {displayStatus === 'PAID' && liveStatus?.receiptNumber ? (
                <Text style={[TYPOGRAPHY.caption, { color: '#16A34A', fontWeight: '700' }]}>
                  Digital POP Issued: {liveStatus.receiptNumber} · Sent to Head &amp; Bursar
                </Text>
              ) : (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {activeTx.instructions}
                </Text>
              )}

              <View style={styles.statusActions}>
                {displayStatus === 'PENDING' ? (
                  <Pressable
                    disabled={checkingStatus}
                    onPress={() => void handleCheckStatusNow()}
                    style={[
                      styles.smallOutlineBtn,
                      { borderColor: colors.border, backgroundColor: colors.background },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {checkingStatus ? 'Checking...' : 'Check Status'}
                    </Text>
                  </Pressable>
                ) : null}
                {activeTx.redirectUrl ? (
                  <Pressable
                    onPress={() => void Linking.openURL(activeTx.redirectUrl!)}
                    style={[styles.smallRedBtn, { backgroundColor: colors.primaryButtonBg }]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                      Open Paynow Checkout
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {loading && !data ? (
            <SkeletonCard height={220} />
          ) : (
            <>
              {/* PAYNOW PAYMENT FORM */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Student Full Name
                </Text>
                <TextInput
                  value={studentFullName}
                  onChangeText={setStudentFullName}
                  placeholder="e.g. Tatenda Moyo"
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  ]}
                />

                <View style={styles.twoCol}>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Student ID
                    </Text>
                    <TextInput
                      value={studentIdInput}
                      onChangeText={setStudentIdInput}
                      placeholder="e.g. FHS-2026-001"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.input,
                        { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      ]}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      Form / Class
                    </Text>
                    <TextInput
                      value={classNameInput}
                      onChangeText={setClassNameInput}
                      placeholder="e.g. Form 1A"
                      placeholderTextColor={colors.textSecondary}
                      style={[
                        styles.input,
                        { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      ]}
                    />
                  </View>
                </View>

                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Currency (Isolated Ledger)
                </Text>
                <View
                  style={[
                    styles.segmentWrap,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  {(['USD', 'ZiG'] as const).map((curr) => {
                    const active = currency === curr;
                    return (
                      <Pressable
                        key={curr}
                        onPress={() => setCurrency(curr)}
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
                        >
                          {curr}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Amount ({currency})
                </Text>
                <TextInput
                  value={amountInput}
                  onChangeText={setAmountInput}
                  placeholder={currency === 'USD' ? 'e.g. 120.00' : 'e.g. 1500.00'}
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  ]}
                />

                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Payment Method
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {METHODS.map((m) => {
                    const active = method === m.key;
                    return (
                      <Pressable
                        key={m.key}
                        onPress={() => setMethod(m.key)}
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
                            {
                              color: active ? colors.primaryButtonText : colors.textPrimary,
                              fontWeight: active ? '700' : '500',
                            },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  {isMobileMethod ? 'Mobile Money Phone Number' : 'Email Address'}
                </Text>
                <TextInput
                  value={phoneOrEmail}
                  onChangeText={setPhoneOrEmail}
                  placeholder={isMobileMethod ? 'e.g. 0771234567' : 'e.g. parent@example.com'}
                  keyboardType={isMobileMethod ? 'phone-pad' : 'email-address'}
                  autoCapitalize="none"
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  ]}
                />

                <Pressable
                  disabled={submitting}
                  onPress={() => void handlePaynowSubmit()}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: colors.primaryButtonBg, opacity: submitting ? 0.6 : 1 },
                  ]}
                >
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.primaryButtonText} />
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.primaryButtonText, fontWeight: '700' },
                    ]}
                  >
                    {submitting ? 'Connecting to Paynow...' : `Pay ${currency} via Paynow`}
                  </Text>
                </Pressable>
              </View>

              {/* PAYMENT HISTORY / POPs */}
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Payment History / POPs
              </Text>

              {!data || data.recentReceipts.length === 0 ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    No payments recorded yet.
                  </Text>
                </View>
              ) : (
                data.recentReceipts.map((r, idx) => {
                  const isPaid = r.status === 'PAID';
                  return (
                    <Pressable
                      key={`${r.reference}-${idx}`}
                      onPress={() => setSelectedPop(r)}
                      style={[
                        styles.card,
                        styles.rowBetween,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                          {fmtMoney(r.currency, r.amount)} · {r.paymentMethod}
                        </Text>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                          {r.receiptNumber ? `POP ${r.receiptNumber}` : r.reference}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor: isPaid
                              ? '#DCFCE7'
                              : r.status === 'PENDING'
                                ? '#FEF3C7'
                                : '#FEE2E2',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            {
                              color: isPaid
                                ? '#16A34A'
                                : r.status === 'PENDING'
                                  ? '#D97706'
                                  : '#DC2626',
                            },
                          ]}
                        >
                          {r.status}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* POP DETAIL MODAL */}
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
                  Proof of Payment (POP)
                </Text>
                <Pressable onPress={() => setSelectedPop(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={[styles.popAmount, { color: '#16A34A' }]}>
                {fmtMoney(selectedPop.currency, selectedPop.amount)}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Receipt #: {selectedPop.receiptNumber ?? 'Pending Confirmation'}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Reference: {selectedPop.reference} · Method: {selectedPop.paymentMethod}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Status: {selectedPop.status}
              </Text>
              <Pressable
                onPress={() => setSelectedPop(null)}
                style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  Close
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
  statusCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 8,
  },
  statusActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  smallOutlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 9,
    alignItems: 'center',
  },
  smallRedBtn: {
    flex: 1,
    borderRadius: RADII.md,
    paddingVertical: 9,
    alignItems: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 8,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  flex: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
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
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: RADII.md,
    marginTop: 6,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  statusPillText: {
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
    maxWidth: 420,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
    gap: 10,
  },
  popAmount: {
    fontSize: 22,
    fontWeight: '800',
  },
});
