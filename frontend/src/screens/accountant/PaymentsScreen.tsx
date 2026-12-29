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
import { accountantApi } from '../../api/endpoints';
import { StudentLedgerRow } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { printReceiptPopPdf } from './popPdf';

interface AccountantPaymentsScreenProps {
  initialStatus?: 'PAID' | 'OWING';
  autoOpenRecord?: boolean;
  onAutoOpenConsumed?: () => void;
}

const METHODS: Array<{ key: 'BANK_DEPOSIT' | 'ZIPIT' | 'ECOCASH' | 'POS_SWIPE'; label: string }> = [
  { key: 'BANK_DEPOSIT', label: 'Cash / Bank' },
  { key: 'ECOCASH', label: 'EcoCash' },
  { key: 'ZIPIT', label: 'ZIPIT' },
  { key: 'POS_SWIPE', label: 'POS Swipe' },
];

function fmtMoney(currency: string, val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${currency} ${safe.toFixed(2)}`;
}

export function AccountantPaymentsScreen({
  initialStatus = 'PAID',
  autoOpenRecord = false,
  onAutoOpenConsumed,
}: AccountantPaymentsScreenProps) {
  const { colors } = useTheme();
  const [statusTab, setStatusTab] = useState<'PAID' | 'OWING'>(initialStatus);
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | 'USD' | 'ZiG'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Bottom-sheet detail modal
  const [selectedRow, setSelectedRow] = useState<StudentLedgerRow | null>(null);
  const [printingPop, setPrintingPop] = useState(false);

  // Record Manual Payment modal
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordRow, setRecordRow] = useState<StudentLedgerRow | null>(null);
  const [payCurrency, setPayCurrency] = useState<'USD' | 'ZiG'>('USD');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'BANK_DEPOSIT' | 'ZIPIT' | 'ECOCASH' | 'POS_SWIPE'>(
    'BANK_DEPOSIT'
  );
  const [payBankName, setPayBankName] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setStatusTab(initialStatus);
  }, [initialStatus]);

  const { data, loading, refreshing, error, refresh } = useApi(
    () => accountantApi.listPayments(statusTab, currencyFilter, searchQuery),
    [statusTab, currencyFilter, searchQuery]
  );

  // If triggered from Home's "Record Payment" quick action, open modal for first student once loaded
  useEffect(() => {
    if (autoOpenRecord && data && data.length > 0 && !recordModalOpen) {
      openRecordPaymentModal(data[0]);
      onAutoOpenConsumed?.();
    }
  }, [autoOpenRecord, data, recordModalOpen, onAutoOpenConsumed]);

  const openRecordPaymentModal = (row: StudentLedgerRow) => {
    setSelectedRow(null);
    setRecordRow(row);
    setPayCurrency(row.usdDue > 0 ? 'USD' : row.zigDue > 0 ? 'ZiG' : 'USD');
    setPayAmount('');
    setPayMethod('BANK_DEPOSIT');
    setPayBankName('');
    setPayRef('');
    setPayNotes('');
    setFormError(null);
    setRecordModalOpen(true);
  };

  const handleSaveManualPayment = async () => {
    if (!recordRow) return;
    const amt = Number(payAmount.trim());
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid amount greater than 0.');
      return;
    }
    setSavingPay(true);
    setFormError(null);
    try {
      const pop = await accountantApi.recordManualPayment({
        enrollmentId: recordRow.enrollmentId,
        currency: payCurrency,
        amount: amt,
        paymentMethod: payMethod,
        bankName: payBankName.trim() || undefined,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
      });
      setRecordModalOpen(false);
      setNotice(
        `Recorded ${fmtMoney(pop.currency, pop.amount)} for ${pop.studentFullName} · POP ${pop.receiptNumber} issued.`
      );
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSavingPay(false);
    }
  };

  const handleDownloadPop = async (receiptId: number | null) => {
    if (!receiptId) {
      setNotice('No verified receipt available yet for this student.');
      return;
    }
    setPrintingPop(true);
    try {
      const pop = await accountantApi.getReceiptPop(receiptId);
      await printReceiptPopPdf(pop);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to generate POP PDF.');
    } finally {
      setPrintingPop(false);
    }
  };

  const handleCallGuardian = (phone: string | null) => {
    if (!phone) {
      setNotice('No guardian phone number on file for this student.');
      return;
    }
    void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Payments Ledger</Text>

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

        {/* Mutually Exclusive Segmented Toggle: Paid | Owing */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {(['PAID', 'OWING'] as const).map((tab) => {
            const active = statusTab === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setStatusTab(tab)}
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
                  {tab === 'PAID' ? 'Paid' : 'Owing'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Search Bar */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.inputBg, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search student, ID, class, or POP #..."
            placeholderTextColor={colors.textSecondary}
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Currency Filter Chips: All | USD | ZiG */}
        <View style={styles.chipsRow}>
          {(['ALL', 'USD', 'ZiG'] as const).map((curr) => {
            const active = currencyFilter === curr;
            return (
              <Pressable
                key={curr}
                onPress={() => setCurrencyFilter(curr)}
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
                  {curr === 'ALL' ? 'All' : curr}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading && !data ? (
          <>
            <SkeletonCard height={86} />
            <SkeletonCard height={86} />
          </>
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon="wallet-outline"
            title={statusTab === 'PAID' ? 'No paid records match' : 'No owing students match'}
            description="Adjust your search or currency filter to view student fee balances."
          />
        ) : (
          data.map((row) => (
            <Pressable
              key={row.enrollmentId}
              onPress={() => setSelectedRow(row)}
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
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '700' }]}>
                    {row.studentFullName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {row.admissionNumber} · {row.className}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: row.isCleared ? '#DCFCE7' : '#FEF3C7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: row.isCleared ? '#16A34A' : '#D97706' },
                    ]}
                  >
                    {row.isCleared ? 'Cleared' : 'Owing'}
                  </Text>
                </View>
              </View>

              <View style={styles.balanceRow}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  USD Paid {fmtMoney('USD', row.usdPaid)} · Due {fmtMoney('USD', row.usdDue)}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  ZiG Paid {fmtMoney('ZiG', row.zigPaid)} · Due {fmtMoney('ZiG', row.zigDue)}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </View>

      {/* BOTTOM-SHEET STUDENT LEDGER DETAIL MODAL */}
      <Modal
        visible={selectedRow !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRow(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedRow(null)} />
          {selectedRow ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    {selectedRow.studentFullName}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {selectedRow.admissionNumber} · {selectedRow.className}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedRow(null)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {/* Isolated USD & ZiG Grid */}
              <View style={styles.twoCol}>
                <View
                  style={[
                    styles.currencyBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>USD LEDGER</Text>
                  <Text style={[TYPOGRAPHY.body, { color: '#16A34A', fontWeight: '700' }]}>
                    Paid: {fmtMoney('USD', selectedRow.usdPaid)}
                  </Text>
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: selectedRow.usdDue > 0 ? '#EA580C' : colors.textSecondary },
                    ]}
                  >
                    Due: {fmtMoney('USD', selectedRow.usdDue)}
                  </Text>
                </View>

                <View
                  style={[
                    styles.currencyBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>ZiG LEDGER</Text>
                  <Text style={[TYPOGRAPHY.body, { color: '#16A34A', fontWeight: '700' }]}>
                    Paid: {fmtMoney('ZiG', selectedRow.zigPaid)}
                  </Text>
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: selectedRow.zigDue > 0 ? '#EA580C' : colors.textSecondary },
                    ]}
                  >
                    Due: {fmtMoney('ZiG', selectedRow.zigDue)}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.lastPayBox,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                  Last Payment
                </Text>
                {selectedRow.lastReceiptNumber ? (
                  <>
                    <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {fmtMoney(
                        selectedRow.lastPaymentCurrency ?? 'USD',
                        selectedRow.lastPaymentAmount ?? 0
                      )}{' '}
                      via {selectedRow.lastPaymentMethod}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      POP: {selectedRow.lastReceiptNumber} · Ref:{' '}
                      {selectedRow.lastPaymentReference ?? 'N/A'}
                    </Text>
                  </>
                ) : (
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    No verified payments yet.
                  </Text>
                )}
              </View>

              {/* Actions */}
              <Pressable
                disabled={printingPop || !selectedRow.lastReceiptId}
                onPress={() => void handleDownloadPop(selectedRow.lastReceiptId)}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: printingPop || !selectedRow.lastReceiptId ? 0.55 : 1,
                  },
                ]}
              >
                <Ionicons name="print-outline" size={18} color={colors.primaryButtonText} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {printingPop ? 'Generating PDF...' : 'Download / Share POP (PDF)'}
                </Text>
              </Pressable>

              <View style={styles.twoCol}>
                <Pressable
                  onPress={() => openRecordPaymentModal(selectedRow)}
                  style={[
                    styles.outlineBtn,
                    styles.flex,
                    { borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                >
                  <Ionicons name="add-circle-outline" size={16} color={colors.textPrimary} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                    Record Payment
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleCallGuardian(selectedRow.guardianPhone)}
                  style={[
                    styles.outlineBtn,
                    styles.flex,
                    { borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                >
                  <Ionicons name="call-outline" size={16} color={colors.textPrimary} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                    Call Guardian
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* RECORD MANUAL PAYMENT MODAL */}
      <Modal
        visible={recordModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRecordModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRecordModalOpen(false)} />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                    Record Manual Payment
                  </Text>
                  {recordRow ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {recordRow.studentFullName} ({recordRow.admissionNumber})
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => setRecordModalOpen(false)}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {formError ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{formError}</Text>
              ) : null}

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Currency (Isolated Ledger)
              </Text>
              <View
                style={[
                  styles.segmentWrap,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                {(['USD', 'ZiG'] as const).map((c) => {
                  const active = payCurrency === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setPayCurrency(c)}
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
                        {c}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Amount ({payCurrency})
              </Text>
              <TextInput
                value={payAmount}
                onChangeText={setPayAmount}
                placeholder="e.g. 150.00"
                keyboardType="decimal-pad"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Method</Text>
              <View style={styles.chipsRow}>
                {METHODS.map((m) => {
                  const active = payMethod === m.key;
                  return (
                    <Pressable
                      key={m.key}
                      onPress={() => setPayMethod(m.key)}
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
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={payBankName}
                onChangeText={setPayBankName}
                placeholder="Bank / Channel (optional, e.g. CBZ, Cash Office)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={payRef}
                onChangeText={setPayRef}
                placeholder="Deposit Slip / Reference # (auto-generated if blank)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <TextInput
                value={payNotes}
                onChangeText={setPayNotes}
                placeholder="Notes (optional)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />

              <Pressable
                disabled={savingPay}
                onPress={() => void handleSaveManualPayment()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: colors.primaryButtonBg, opacity: savingPay ? 0.6 : 1 },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText, fontWeight: '700' }]}>
                  {savingPay ? 'Recording & Issuing POP...' : `Record ${payCurrency} & Issue POP`}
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
  noticeBanner: {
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flex: { flex: 1 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  balanceRow: {
    gap: 2,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: RADII.lg,
    borderTopRightRadius: RADII.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  currencyBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
    gap: 3,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  lastPayBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '86%',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  modalScroll: {
    padding: 16,
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
  },
});
