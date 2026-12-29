package com.friendshiphigh.accountant;

import com.friendshiphigh.accountant.dto.AccountantDtos.AccountantOverviewResponse;
import com.friendshiphigh.accountant.dto.AccountantDtos.ManualPaymentRequest;
import com.friendshiphigh.accountant.dto.AccountantDtos.ReceiptPopResponse;
import com.friendshiphigh.accountant.dto.AccountantDtos.StudentLedgerRow;
import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/accountant")
@RequiredArgsConstructor
public class AccountantController {

    private static final String READ_ROLES =
            "hasAnyRole('ACCOUNTANT', 'BURSAR', 'ACCOUNTS_CLERK', 'HEAD')";
    private static final String WRITE_ROLES =
            "hasAnyRole('ACCOUNTANT', 'BURSAR', 'ACCOUNTS_CLERK')";

    private final AccountantService accountantService;

    @GetMapping("/overview")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<AccountantOverviewResponse>> getOverview(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Accountant overview retrieved",
                accountantService.getOverview(currentUser.getId())
        ));
    }

    @GetMapping("/payments")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<List<StudentLedgerRow>>> listPayments(
            @RequestParam(defaultValue = "PAID") String status,
            @RequestParam(defaultValue = "ALL") String currency,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Accountant ledger retrieved",
                accountantService.listPaymentsLedger(status, currency, q)
        ));
    }

    @PostMapping("/payments/manual")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ReceiptPopResponse>> recordManualPayment(
            @Valid @RequestBody ManualPaymentRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Payment recorded and POP issued",
                        accountantService.recordManualPayment(request, currentUser.getId())
                ));
    }

    @GetMapping("/receipts/{receiptId}/pop")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<ReceiptPopResponse>> getReceiptPop(@PathVariable Long receiptId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Receipt POP retrieved",
                accountantService.getReceiptPop(receiptId)
        ));
    }
}
