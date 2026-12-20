import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { financeApi } from '../../api/endpoints';
import { Currency, StudentStatementResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

function formatMoney(currency: Currency, amount: number): string {
  const num = Number(amount || 0).toFixed(2);
  return currency === 'USD' ? `$${num}` : `ZiG ${num}`;
}

/**
 * Read-only USD / ZiG fee statement for PARENT / STUDENT roles.
 * Strictly separates USD and ZiG balances into distinct cards — never mixes or converts them.
 */
export function FeeStatementScreen() {
  const { colors } = useTheme();

  const [enrollmentIdInput, setEnrollmentIdInput] = useState('');
  const [statement, setStatement] = useState<StudentStatementResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatement = async () => {
    const id = Number(enrollmentIdInput.trim());
    if (!Number.isInteger(id) || id <= 0) {
      setError('Enter a valid numeric Enrollment ID.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const data = await financeApi.getStudentStatement(id);
      setStatement(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fee statement.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Fee Statement</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Read-only USD and ZiG fee balances (kept strictly separate).
        </Text>
      </View>

      <View style={styles.row}>
        <TextInput
          value={enrollmentIdInput}
          onChangeText={setEnrollmentIdInput}
          placeholder="Enrollment ID"
          placeholderTextColor={colors.textSecondary}
          keyboardType="number-pad"
          style={[
            styles.input,
            {
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />
        <Pressable
          disabled={loading}
          onPress={() => void loadStatement()}
          style={[
            styles.primaryBtn,
            { backgroundColor: colors.primaryButtonBg, opacity: loading ? 0.6 : 1 },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
            {loading ? 'Loading...' : 'View'}
          </Text>
        </Pressable>
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void loadStatement()} /> : null}
      {loading ? (
        <View style={styles.stack}>
          <SkeletonCard height={120} />
          <SkeletonCard height={120} />
        </View>
      ) : null}

      {!loading && !statement && !error ? (
        <EmptyState
          icon="wallet-outline"
          title="No fee statement loaded"
          description="Enter your student Enrollment ID to view separate USD and ZiG fee statements."
        />
      ) : null}

      {!loading && statement ? (
        <View style={styles.stack}>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
              {statement.studentName} ({statement.admissionNumber})
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {statement.className} · {statement.termName} ({statement.academicYear})
            </Text>
          </View>

          {statement.balances.map((bal) => (
            <View
              key={bal.currency}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {bal.currency} Ledger
                </Text>
                <View style={[styles.badge, { backgroundColor: colors.pillBg }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.pillText }]}>
                    {bal.invoiceStatus ?? 'NO INVOICE'}
                  </Text>
                </View>
              </View>

              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>Invoiced</Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                  {formatMoney(bal.currency, bal.totalInvoiced)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                  Verified Paid
                </Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                  {formatMoney(bal.currency, bal.totalVerifiedPaid)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                  Pending Verification
                </Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                  {formatMoney(bal.currency, bal.pendingVerificationAmount)}
                </Text>
              </View>
              <View style={[styles.rowBetween, styles.totalRow, { borderTopColor: colors.border }]}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Outstanding ({bal.currency})
                </Text>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {formatMoney(bal.currency, bal.outstandingBalance)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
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
  stack: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: 14,
  },
  primaryBtn: {
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.sm,
  },
  totalRow: {
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
