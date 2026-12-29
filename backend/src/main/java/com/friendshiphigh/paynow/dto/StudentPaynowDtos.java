package com.friendshiphigh.paynow.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public final class StudentPaynowDtos {

    private StudentPaynowDtos() {
    }

    public record CurrencyFeeSummary(
            String currency,
            BigDecimal totalBilled,
            BigDecimal totalPaid,
            BigDecimal balanceDue
    ) {
    }

    public record SubjectPerformanceItem(
            String subjectCode,
            String subjectName,
            int averagePct,
            String grade
    ) {
    }

    public record PaymentReceiptItem(
            String reference,
            String receiptNumber,
            String currency,
            BigDecimal amount,
            String paymentMethod,
            String status,
            String paynowReference,
            OffsetDateTime timestamp
    ) {
    }

    public record StudentOverviewResponse(
            Long studentId,
            String admissionNumber,
            String studentFullName,
            String className,
            String termName,
            int termAveragePct,
            int attendancePct,
            int presentDays,
            int totalDays,
            CurrencyFeeSummary usdFees,
            CurrencyFeeSummary zigFees,
            List<SubjectPerformanceItem> subjectMarks,
            List<PaymentReceiptItem> recentReceipts
    ) {
    }

    public record PaynowInitiateRequest(
            @NotBlank(message = "studentFullName is required") @Size(max = 150) String studentFullName,
            @NotBlank(message = "studentId is required") @Size(max = 50) String studentId,
            @NotBlank(message = "className is required") @Size(max = 100) String className,
            @NotBlank(message = "currency is required") String currency,
            @NotNull(message = "amount is required") @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
            @NotBlank(message = "phoneOrEmail is required") @Size(max = 150) String phoneOrEmail,
            @NotBlank(message = "method is required") String method
    ) {
    }

    public record PaynowInitiateResponse(
            String reference,
            String status,
            String currency,
            BigDecimal amount,
            String method,
            String redirectUrl,
            String pollUrl,
            boolean sandboxMode,
            String instructions
    ) {
    }

    public record PaynowStatusResponse(
            String reference,
            String status,
            String currency,
            BigDecimal amount,
            String method,
            String studentFullName,
            String studentCode,
            String className,
            String paynowReference,
            String receiptNumber,
            OffsetDateTime paidAt,
            OffsetDateTime createdAt
    ) {
    }

    public record PaynowWebhookResult(
            String reference,
            String status,
            String receiptNumber,
            boolean ledgerUpdated,
            boolean notificationsSent
    ) {
    }
}
