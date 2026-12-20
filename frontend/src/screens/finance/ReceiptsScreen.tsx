import React, { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { aiApi, financeApi } from '../../api/endpoints';
import { Currency, DepositSlipOcrResponse, PaymentResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { OfflineBanner } from '../../components/OfflineBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

function formatMoney(currency: Currency, amount: number): string {
  const num = Number(amount || 0).toFixed(2);
  return currency === 'USD' ? `$${num}` : `ZiG ${num}`;
}

/**
 * Verified sequential receipts (USD & ZiG separated) + Deposit-Slip OCR preview.
 * Human-in-the-loop preview ONLY — never auto-commits a deposit.
 */
export function ReceiptsScreen() {
  const { colors } = useTheme();

  const [ocrDraft, setOcrDraft] = useState<DepositSlipOcrResponse | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [cameraDenied, setCameraDenied] = useState(false);

  const { data, loading, refreshing, error, isOffline, refresh } = useApi(
    () => financeApi.listPayments('VERIFIED'),
    []
  );

  const usdReceipts = (data ?? []).filter((p) => p.currency === 'USD');
  const zigReceipts = (data ?? []).filter((p) => p.currency === 'ZiG');

  const runDepositSlipOcr = async (asset: ImagePicker.ImagePickerAsset) => {
    setOcrError(null);
    setOcrLoading(true);
    try {
      const response = await aiApi.extractDepositSlip({
        uri: asset.uri,
        name: asset.fileName ?? 'deposit-slip.jpg',
        type: asset.mimeType ?? 'image/jpeg',
      });
      setOcrDraft(response);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Unable to extract deposit slip.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleCamera = async () => {
    setOcrError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setCameraDenied(true);
      return;
    }
    setCameraDenied(false);
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      await runDepositSlipOcr(result.assets[0]);
    }
  };

  const handleGallery = async () => {
    setOcrError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setOcrError('Photo library permission is required to upload a deposit slip.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      await runDepositSlipOcr(result.assets[0]);
    }
  };

  const renderReceiptList = (sectionCurrency: Currency, items: PaymentResponse[]) => (
    <View style={styles.section}>
      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
        Verified {sectionCurrency} Receipts ({items.length})
      </Text>
      {items.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={`No verified ${sectionCurrency} receipts`}
          description={`Once a ${sectionCurrency} payment is verified, its sequential receipt will appear here.`}
        />
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {item.receiptNumber ?? `Payment #${item.id}`}
              </Text>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                {formatMoney(item.currency, item.amount)}
              </Text>
            </View>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              Enrollment #{item.enrollmentId} · Ref: {item.bankReference}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {item.paymentMethod} · Verified by {item.verifiedBy ?? 'Bursar'} on {item.depositDate}
            </Text>
          </View>
        ))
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
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Receipts & OCR</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Verified sequential receipts and deposit-slip OCR preview.
        </Text>
      </View>

      {isOffline ? <OfflineBanner onRetry={() => void refresh()} /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {ocrError ? <ErrorBanner message={ocrError} onRetry={() => setOcrError(null)} /> : null}

      {cameraDenied ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.warningBg, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.warningText }]}>
            Camera access needed
          </Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.warningText }]}>
            Camera access is needed to scan bank deposit slips. You can enable it in Settings or
            upload a photo instead.
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={[styles.primaryBtn, { backgroundColor: colors.primaryButtonBg }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                Allow in Settings
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleGallery()}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>
                Upload a photo instead
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Deposit Slip OCR Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
          Deposit-Slip OCR Preview
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          Extracts amount, currency, reference, and student hint for manual review.
        </Text>
        <View style={styles.row}>
          <Pressable
            disabled={ocrLoading}
            onPress={() => void handleCamera()}
            style={[
              styles.primaryBtn,
              styles.flex,
              { backgroundColor: colors.primaryButtonBg, opacity: ocrLoading ? 0.6 : 1 },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
              Scan Slip
            </Text>
          </Pressable>
          <Pressable
            disabled={ocrLoading}
            onPress={() => void handleGallery()}
            style={[
              styles.secondaryBtn,
              styles.flex,
              { borderColor: colors.border, opacity: ocrLoading ? 0.6 : 1 },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary }]}>Upload Photo</Text>
          </Pressable>
        </View>

        {ocrLoading ? <SkeletonCard height={110} /> : null}

        {ocrDraft ? (
          <View style={[styles.draftBox, { borderColor: colors.border }]}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              OCR DRAFT (PREVIEW ONLY — NOT SAVED)
            </Text>
            {ocrDraft.warning ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.warningText }]}>
                {ocrDraft.warning}
              </Text>
            ) : null}
            <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
              Amount: {ocrDraft.currency ?? '—'} {ocrDraft.amount ?? '—'}
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
              Bank / Ref: {ocrDraft.bankName ?? '—'} · {ocrDraft.bankReference ?? '—'}
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
              Date: {ocrDraft.depositDate ?? '—'} · Method: {ocrDraft.paymentMethod ?? '—'}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              Student Hint: {ocrDraft.studentNameHint ?? '—'} ({ocrDraft.admissionNumberHint ?? '—'})
            </Text>
          </View>
        ) : null}
      </View>

      {loading && !data ? (
        <View style={styles.section}>
          <SkeletonCard height={100} />
          <SkeletonCard height={100} />
        </View>
      ) : (
        <>
          {renderReceiptList('USD', usdReceipts)}
          {renderReceiptList('ZiG', zigReceipts)}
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
    alignItems: 'center',
  },
  primaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
  },
  secondaryBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  draftBox: {
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    gap: 4,
  },
});
