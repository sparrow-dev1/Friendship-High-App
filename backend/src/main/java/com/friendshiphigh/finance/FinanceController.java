package com.friendshiphigh.finance;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.finance.dto.FinanceDtos.CapturePaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.CreateFeeStructureRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.DailySummaryResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.FeeStructureResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.GenerateInvoicesRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.GenerateInvoicesResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.PaymentResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.RejectPaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.ReversePaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.ReversePaymentResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.StudentStatementResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.VerifyPaymentResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/finance")
@RequiredArgsConstructor
public class FinanceController {

    /** Configure fees and generate invoices. */
    private static final String FINANCE_ADMIN = "hasAnyRole('ACCOUNTANT', 'BURSAR', 'HEAD')";
    /** Staff who may look at fee setup, payments and any student's statement. */
    private static final String FINANCE_STAFF_READ = "hasAnyRole('ACCOUNTANT', 'BURSAR', 'HEAD', 'ACCOUNTS_CLERK')";
    /** Record deposits awaiting verification. */
    private static final String PAYMENT_CAPTURE = "hasAnyRole('ACCOUNTS_CLERK', 'ACCOUNTANT', 'BURSAR')";
    /** Verify / reject deposits and issue receipts. */
    private static final String PAYMENT_VERIFY = "hasAnyRole('ACCOUNTANT', 'BURSAR', 'HEAD')";
    /** Immutable reversals of verified payments. */
    private static final String PAYMENT_REVERSE = "hasAnyRole('ACCOUNTANT', 'BURSAR', 'HEAD')";
    /** Daily collection reports (SDC is read-only). */
    private static final String REPORTS_READ = "hasAnyRole('ACCOUNTANT', 'BURSAR', 'HEAD', 'SDC')";
    /** Finance staff, or a parent/student viewing their own linked enrollment. */
    private static final String STATEMENT_READ = FINANCE_STAFF_READ
            + " or (hasAnyRole('PARENT', 'STUDENT') and @financeAccessGuard.canViewStatement(#enrollmentId))";

    private final FinanceService financeService;

    // ------------------------------------------------------------------ fee structures

    @PostMapping("/fee-structures")
    @PreAuthorize(FINANCE_ADMIN)
    public ResponseEntity<ApiResponse<FeeStructureResponse>> createFeeStructure(
            @Valid @RequestBody CreateFeeStructureRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Fee structure created", financeService.createFeeStructure(request)));
    }

    @GetMapping("/fee-structures")
    @PreAuthorize(FINANCE_STAFF_READ)
    public ResponseEntity<ApiResponse<List<FeeStructureResponse>>> listFeeStructures(
            @RequestParam(required = false) Long termId,
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) Integer formLevel,
            @RequestParam(defaultValue = "true") boolean activeOnly) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Fee structures retrieved",
                financeService.listFeeStructures(termId, parseCurrency(currency), formLevel, activeOnly)
        ));
    }

    // ------------------------------------------------------------------ invoices

    @PostMapping("/invoices/generate")
    @PreAuthorize(FINANCE_ADMIN)
    public ResponseEntity<ApiResponse<GenerateInvoicesResponse>> generateInvoices(
            @Valid @RequestBody GenerateInvoicesRequest request) {
        GenerateInvoicesResponse result = financeService.generateTermInvoices(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(result.invoicesCreated() + " invoice(s) generated", result));
    }

    // ------------------------------------------------------------------ payments

    @PostMapping("/payments")
    @PreAuthorize(PAYMENT_CAPTURE)
    public ResponseEntity<ApiResponse<PaymentResponse>> capturePayment(
            @Valid @RequestBody CapturePaymentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Payment captured and awaiting verification", financeService.capturePayment(request)));
    }

    @GetMapping("/payments")
    @PreAuthorize(FINANCE_STAFF_READ)
    public ResponseEntity<ApiResponse<List<PaymentResponse>>> listPayments(
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(required = false) Long enrollmentId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Payments retrieved",
                financeService.listPayments(status, enrollmentId)
        ));
    }

    @PatchMapping("/payments/{id}/verify")
    @PreAuthorize(PAYMENT_VERIFY)
    public ResponseEntity<ApiResponse<VerifyPaymentResponse>> verifyPayment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Payment verified and receipt issued",
                financeService.verifyPayment(id)
        ));
    }

    @PatchMapping("/payments/{id}/reject")
    @PreAuthorize(PAYMENT_VERIFY)
    public ResponseEntity<ApiResponse<PaymentResponse>> rejectPayment(
            @PathVariable Long id,
            @Valid @RequestBody RejectPaymentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Payment rejected",
                financeService.rejectPayment(id, request)
        ));
    }

    @PostMapping("/payments/{id}/reverse")
    @PreAuthorize(PAYMENT_REVERSE)
    public ResponseEntity<ApiResponse<ReversePaymentResponse>> reversePayment(
            @PathVariable Long id,
            @Valid @RequestBody ReversePaymentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Payment reversed via ledger entry", financeService.reversePayment(id, request)));
    }

    // ------------------------------------------------------------------ statements & reports

    @GetMapping("/students/{enrollmentId}/statement")
    @PreAuthorize(STATEMENT_READ)
    public ResponseEntity<ApiResponse<StudentStatementResponse>> getStatement(@PathVariable Long enrollmentId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student statement retrieved",
                financeService.getStudentStatement(enrollmentId)
        ));
    }

    @GetMapping("/reports/daily-summary")
    @PreAuthorize(REPORTS_READ)
    public ResponseEntity<ApiResponse<DailySummaryResponse>> getDailySummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Daily collections summary retrieved",
                financeService.getDailySummary(date)
        ));
    }

    private static Currency parseCurrency(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Currency.fromCode(value);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException(ex.getMessage());
        }
    }
}
