import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { financeApi } from '../../api/endpoints';
import { Currency, PaymentMethod, PaymentResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

const PAYMENT_METHODS: Array<Exclude<PaymentMethod, 'REVERSAL'>> = [
  'BANK_DEPOSIT',
  'ZIPIT',
  'ECOCASH',
  'POS_SWIPE',
];

function formatMoney(currency: Currency, amount: number): string {
  const num = Number(amount || 0).toFixed(2);
  return currency === 'USD' ? `$${num}` : `ZiG ${num}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Dual-currency (USD / ZiG) fee capture and verification queue.
 * Strictly separates USD and ZiG ledgers — never mixes or auto-converts currencies.
 */
export function FeesScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const canVerify = user?.primaryRole === 'BURSAR';

  const [currency, setCurrency] = useState<Currency>('USD');
  const [enrollmentId, setEnrollmentId] = useState('');
  const [amount, setAmount] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [bankName, setBankName] = useState('');
  const [depositDate, setDepositDate] = useState(todayIso());
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, 'REVERSAL'>>('BANK_DEPOSIT');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(
    () => financeApi.listPayments('PENDING_VERIFICATION'),
    []
  );

  const usdQueue = (data ?? []).filter((p) => p.currency === 'USD');
  const zigQueue = (data ?? []).filter((p) => p.currency === 'ZiG');

  const handleCapture = async () => {
    setActionError(null);
    setSuccessMsg(null);

    const parsedEnrollmentId = Number(enrollmentId.trim());
    const parsedAmount = Number(amount.trim());
    if (!Number.isInteger(parsedEnrollmentId) || parsedEnrollmentId <= 0) {
      setActionError('Enter a valid numeric Enrollment ID.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setActionError('Enter a valid amount greater than 0.');
      return;
    }
    if (!bankReference.trim()) {
      setActionError('Bank / transaction reference is required.');
      return;
    }

    setSubmitting(true);
    try {
      await financeApi.capturePayment({
        enrollmentId: parsedEnrollmentId,
        currency,
        amount: parsedAmount,
        paymentMethod,
        bankName: bankName.trim() || undefined,
        bankReference: bankReference.trim(),
        depositDate: depositDate.trim() || todayIso(),
      });
      setAmount('');
      setBankReference('');
      setBankName('');
      setSuccessMsg(`${currency} deposit captured and queued for verification.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to capture payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (payment: PaymentResponse) => {
    setActionError(null);
    setSuccessMsg(null);
    setBusyId(payment.id);
    try {
      const res = await financeApi.verifyPayment(payment.id);
      setSuccessMsg(`Verified. Receipt ${res.receipt.receiptNumber} issued.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (payment: PaymentResponse) => {
    setActionError(null);
    setSuccessMsg(null);
    setBusyId(payment.id);
    try {
      await financeApi.rejectPayment(payment.id, {
        reason: 'Bank reference could not be reconciled',
      });
      setSuccessMsg(`Payment #${payment.id} rejected.`);
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  const renderQueueSection = (sectionCurrency: Currency, items: PaymentResponse[]) => (
    <View style={styles.section}>
      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
        {sectionCurrency} Verification Queue ({items.length})
      </Text>
      {items.length === 0 ? (
        <EmptyState
          icon="card-outline"
          title={`No pending ${sectionCurrency} deposits`}
          description={`Captured ${sectionCurrency} payments awaiting verification will appear here.`}
        />
      ) : (
        items.map((item) => {
          const isBusy = busyId === item.id;
          return (
            <View
              key={item.id}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {formatMoney(item.currency, item.amount)}
                </Text>
                <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>
                    {item.paymentMethod}
                  </Text>
                </View>
              </View>
              <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                Enrollment #{item.enrollmentId} · Ref: {item.bankReference}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Deposited {item.depositDate}
                {item.bankName ? ` · ${item.bankName}` : ''}
              </Text>
              {canVerify ? (
                <View style={styles.row}>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => void handleVerify(item)}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.primaryButtonBg, opacity: isBusy ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                      {isBusy ? 'Verifying...' : 'Verify & Issue Receipt'}
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => void handleReject(item)}
                    style={[
                      styles.secondaryBtn,
                      { borderColor: colors.error, opacity: isBusy ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>Reject</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Fees & Deposits</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Capture deposits and verify separate USD and ZiG ledgers.
        </Text>
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {actionError ? <ErrorBanner message={actionError} /> : null}
      {successMsg ? (
        <View
          style={[
            styles.notice,
            { backgroundColor: colors.successBg, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.successText }]}>{successMsg}</Text>
        </View>
      ) : null}

      {/* Capture Deposit Form */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
          Capture Deposit
        </Text>

        <View style={styles.row}>
          {(['USD', 'ZiG'] as Currency[]).map((curr) => {
            const active = currency === curr;
            return (
              <Pressable
                key={curr}
                onPress={() => setCurrency(curr)}
                style={[
                  styles.currencyTab,
                  {
                    backgroundColor: active ? colors.primaryButtonBg : colors.inputBg,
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
                  {curr}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.row}>
          <TextInput
            value={enrollmentId}
            onChangeText={setEnrollmentId}
            placeholder="Enrollment ID"
            placeholderTextColor={colors.textSecondary}
            keyboardType="number-pad"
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
            value={amount}
            onChangeText={setAmount}
            placeholder={`Amount (${currency})`}
            placeholderTextColor={colors.textSecondary}
            keyboardType="decimal-pad"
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
        </View>

        <TextInput
          value={bankReference}
          onChangeText={setBankReference}
          placeholder="Bank / Transaction Reference"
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

        <View style={styles.row}>
          <TextInput
            value={bankName}
            onChangeText={setBankName}
            placeholder="Bank (optional)"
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
            value={depositDate}
            onChangeText={setDepositDate}
            placeholder="YYYY-MM-DD"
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
        </View>

        <View style={styles.methodsRow}>
          {PAYMENT_METHODS.map((method) => {
            const active = paymentMethod === method;
            return (
              <Pressable
                key={method}
                onPress={() => setPaymentMethod(method)}
                style={[
                  styles.methodChip,
                  {
                    backgroundColor: active ? colors.primaryButtonBg : colors.pillBg,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPOGRAPHY.caption,
                    { color: active ? colors.primaryButtonText : colors.pillText },
                  ]}
                >
                  {method.replace('_', ' ')}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          disabled={submitting}
          onPress={() => void handleCapture()}
          style={[
            styles.submitBtn,
            { backgroundColor: colors.primaryButtonBg, opacity: submitting ? 0.6 : 1 },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
            {submitting ? 'Capturing...' : `Capture ${currency} Payment`}
          </Text>
        </Pressable>
      </View>

      {loading && !data ? (
        <View style={styles.section}>
          <SkeletonCard height={120} />
          <SkeletonCard height={120} />
        </View>
      ) : (
        <>
          {renderQueueSection('USD', usdQueue)}
          {renderQueueSection('ZiG', zigQueue)}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  header: {
    gap: SPACING.xs,
  },
  section: {
    gap: SPACING.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flex: {
    flex: 1,
  },
  currencyTab: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  methodsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  methodChip: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.full,
  },
  submitBtn: {
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  primaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.sm,
  },
  notice: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
});
