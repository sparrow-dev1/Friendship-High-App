package com.friendshiphigh.finance.dto;

import com.friendshiphigh.finance.Currency;
import com.friendshiphigh.finance.InvoiceStatus;
import com.friendshiphigh.finance.PaymentMethod;
import com.friendshiphigh.finance.PaymentStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class FinanceDtos {

    private FinanceDtos() {
    }

    // ------------------------------------------------------------------ fee structures

    public record CreateFeeStructureRequest(
            @NotNull(message = "Term is required") Long termId,
            @Min(value = 1, message = "Form level must be between 1 and 6")
            @Max(value = 6, message = "Form level must be between 1 and 6") Integer formLevel,
            @NotNull(message = "Currency is required (USD or ZiG)") Currency currency,
            @NotBlank(message = "Item code is required")
            @Size(max = 50, message = "Item code must be at most 50 characters")
            @Pattern(regexp = "^[A-Za-z0-9_]+$", message = "Item code may only contain letters, digits and underscores")
            String itemCode,
            @NotBlank(message = "Description is required")
            @Size(max = 150, message = "Description must be at most 150 characters") String description,
            @NotNull(message = "Amount is required")
            @DecimalMin(value = "0.00", message = "Amount cannot be negative")
            @Digits(integer = 10, fraction = 2, message = "Amount must have at most 10 digits and 2 decimal places")
            BigDecimal amount,
            @Min(value = 1, message = "Priority order must be 1 or greater") Integer priorityOrder
    ) {
    }

    public record FeeStructureResponse(
            Long id,
            Long academicYearId,
            String academicYearName,
            Long termId,
            String termName,
            Integer formLevel,
            Currency currency,
            String itemCode,
            String description,
            BigDecimal amount,
            Integer priorityOrder,
            boolean active,
            OffsetDateTime createdAt
    ) {
    }

    // ------------------------------------------------------------------ invoices

    public record GenerateInvoicesRequest(
            @NotNull(message = "Term is required") Long termId,
            Long classId,
            Long enrollmentId,
            LocalDate issuedDate,
            LocalDate dueDate
    ) {
    }

    public record InvoiceItemResponse(
            Long id,
            Long feeStructureId,
            String itemCode,
            String description,
            BigDecimal amount,
            Integer priorityOrder
    ) {
    }

    public record InvoiceResponse(
            Long id,
            String invoiceNumber,
            Long enrollmentId,
            Currency currency,
            BigDecimal totalAmount,
            InvoiceStatus status,
            LocalDate issuedDate,
            LocalDate dueDate,
            List<InvoiceItemResponse> items
    ) {
    }

    public record GenerateInvoicesResponse(
            Long termId,
            int enrollmentsConsidered,
            int invoicesCreated,
            int skippedAlreadyInvoiced,
            int skippedNoApplicableFees,
            int skippedInactiveEnrollment,
            List<InvoiceResponse> invoices
    ) {
    }

    // ------------------------------------------------------------------ payments

    public record CapturePaymentRequest(
            @NotNull(message = "Enrollment is required") Long enrollmentId,
            Long invoiceId,
            @NotNull(message = "Currency is required (USD or ZiG)") Currency currency,
            @NotNull(message = "Amount is required")
            @DecimalMin(value = "0.01", message = "Amount must be greater than zero")
            @Digits(integer = 10, fraction = 2, message = "Amount must have at most 10 digits and 2 decimal places")
            BigDecimal amount,
            @NotNull(message = "Payment method is required") PaymentMethod paymentMethod,
            @Size(max = 100, message = "Bank name must be at most 100 characters") String bankName,
            @NotBlank(message = "Bank / transaction reference is required")
            @Size(max = 100, message = "Bank reference must be at most 100 characters") String bankReference,
            @NotNull(message = "Deposit date is required")
            @PastOrPresent(message = "Deposit date cannot be in the future") LocalDate depositDate,
            @DecimalMin(value = "0.0001", message = "Exchange rate must be greater than zero")
            @Digits(integer = 10, fraction = 4, message = "Exchange rate must have at most 10 digits and 4 decimal places")
            BigDecimal exchangeRateSnapshot,
            @Size(max = 2000, message = "Notes must be at most 2000 characters") String notes
    ) {
    }

    public record RejectPaymentRequest(
            @NotBlank(message = "A rejection reason is required")
            @Size(max = 500, message = "Reason must be at most 500 characters") String reason
    ) {
    }

    public record ReversePaymentRequest(
            @NotBlank(message = "A reversal reason is required")
            @Size(max = 500, message = "Reason must be at most 500 characters") String reason
    ) {
    }

    public record PaymentResponse(
            Long id,
            Long enrollmentId,
            Long invoiceId,
            String invoiceNumber,
            Currency currency,
            BigDecimal amount,
            PaymentMethod paymentMethod,
            String bankName,
            String bankReference,
            LocalDate depositDate,
            PaymentStatus status,
            Long reversedPaymentId,
            BigDecimal exchangeRateSnapshot,
            String notes,
            String capturedBy,
            String verifiedBy,
            OffsetDateTime verifiedAt,
            OffsetDateTime createdAt,
            String receiptNumber
    ) {
    }

    public record ReceiptResponse(
            Long id,
            String receiptNumber,
            Long paymentId,
            Currency currency,
            BigDecimal amount,
            PaymentMethod paymentMethod,
            String bankReference,
            PaymentStatus paymentStatus,
            OffsetDateTime issuedAt,
            String issuedBy
    ) {
    }

    public record VerifyPaymentResponse(
            PaymentResponse payment,
            ReceiptResponse receipt,
            InvoiceStatus invoiceStatus
    ) {
    }

    public record ReversePaymentResponse(
            PaymentResponse originalPayment,
            PaymentResponse reversalEntry,
            InvoiceStatus invoiceStatus
    ) {
    }

    // ------------------------------------------------------------------ statement

    public record ItemAllocation(
            String itemCode,
            String description,
            Integer priorityOrder,
            BigDecimal amount,
            BigDecimal allocated,
            BigDecimal outstanding
    ) {
    }

    public record CurrencyBalance(
            Currency currency,
            BigDecimal totalInvoiced,
            BigDecimal totalVerifiedPaid,
            BigDecimal pendingVerificationAmount,
            BigDecimal outstandingBalance,
            String invoiceNumber,
            InvoiceStatus invoiceStatus,
            List<ItemAllocation> allocations
    ) {
    }

    public record StudentStatementResponse(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            String termName,
            String academicYear,
            String className,
            List<CurrencyBalance> balances,
            List<InvoiceResponse> invoices,
            List<PaymentResponse> payments,
            List<ReceiptResponse> receipts,
            OffsetDateTime generatedAt
    ) {
    }

    // ------------------------------------------------------------------ reports

    public record MethodBreakdown(
            PaymentMethod paymentMethod,
            long count,
            BigDecimal amount
    ) {
    }

    public record CurrencyDailySummary(
            Currency currency,
            BigDecimal grossCollected,
            BigDecimal reversals,
            BigDecimal netCollected,
            long verifiedCount,
            long reversalCount,
            long pendingCapturedCount,
            BigDecimal pendingCapturedAmount,
            List<MethodBreakdown> byMethod
    ) {
    }

    public record DailySummaryResponse(
            LocalDate date,
            String timeZone,
            List<CurrencyDailySummary> currencies
    ) {
    }
}
