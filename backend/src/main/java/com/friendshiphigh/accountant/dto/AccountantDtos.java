package com.friendshiphigh.accountant.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class AccountantDtos {

    private AccountantDtos() {
    }

    public record CurrencyCollectionToday(
            String currency,
            BigDecimal totalCollected,
            int paymentCount
    ) {
    }

    public record RecentAccountantPaymentItem(
            Long paymentId,
            Long receiptId,
            String receiptNumber,
            Long studentId,
            String admissionNumber,
            String studentFullName,
            String className,
            String currency,
            BigDecimal amount,
            String paymentMethod,
            String reference,
            OffsetDateTime timestamp
    ) {
    }

    public record AccountantNotificationItem(
            Long id,
            String title,
            String message,
            String receiptNumber,
            String currency,
            BigDecimal amount,
            OffsetDateTime createdAt
    ) {
    }

    public record AccountantOverviewResponse(
            String staffName,
            String termName,
            CurrencyCollectionToday usdToday,
            CurrencyCollectionToday zigToday,
            int clearedStudentsCount,
            int owingStudentsCount,
            List<RecentAccountantPaymentItem> newPayments,
            List<AccountantNotificationItem> notifications
    ) {
    }

    public record StudentLedgerRow(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentFullName,
            String className,
            String guardianName,
            String guardianPhone,
            BigDecimal usdBilled,
            BigDecimal usdPaid,
            BigDecimal usdDue,
            BigDecimal zigBilled,
            BigDecimal zigPaid,
            BigDecimal zigDue,
            boolean isCleared,
            Long lastReceiptId,
            String lastReceiptNumber,
            String lastPaymentMethod,
            String lastPaymentReference,
            String lastPaymentCurrency,
            BigDecimal lastPaymentAmount,
            OffsetDateTime lastPaymentDate
    ) {
    }

    public record ManualPaymentRequest(
            @NotNull(message = "enrollmentId is required") Long enrollmentId,
            @NotBlank(message = "currency is required") String currency,
            @NotNull(message = "amount is required") @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
            @NotBlank(message = "paymentMethod is required") String paymentMethod,
            @Size(max = 100) String bankName,
            @Size(max = 100) String reference,
            LocalDate depositDate,
            @Size(max = 500) String notes
    ) {
    }

    public record ReceiptPopResponse(
            Long receiptId,
            String receiptNumber,
            String schoolName,
            String termName,
            String studentFullName,
            String admissionNumber,
            String className,
            String currency,
            BigDecimal amount,
            String paymentMethod,
            String bankName,
            String reference,
            String issuedByName,
            OffsetDateTime issuedAt,
            String notes
    ) {
    }
}
