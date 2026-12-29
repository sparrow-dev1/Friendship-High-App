package com.friendshiphigh.paynow;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowInitiateRequest;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowInitiateResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowStatusResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowWebhookResult;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.StudentOverviewResponse;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PaynowStudentController {

    private static final String PORTAL_ROLES =
            "hasAnyRole('STUDENT', 'PARENT', 'HEAD', 'ACCOUNTANT', 'BURSAR', 'ACCOUNTS_CLERK')";

    private final PaynowStudentService paynowStudentService;

    @GetMapping("/student/overview")
    @PreAuthorize(PORTAL_ROLES)
    public ResponseEntity<ApiResponse<StudentOverviewResponse>> getStudentOverview(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student overview retrieved",
                paynowStudentService.getStudentOverview(currentUser.getId())
        ));
    }

    @PostMapping("/payments/paynow/initiate")
    @PreAuthorize(PORTAL_ROLES)
    public ResponseEntity<ApiResponse<PaynowInitiateResponse>> initiatePaynow(
            @Valid @RequestBody PaynowInitiateRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Paynow payment initiated",
                        paynowStudentService.initiatePaynow(request, currentUser.getId())
                ));
    }

    /**
     * Paynow server-to-server Result URL (form-urlencoded from Paynow).
     */
    @PostMapping(value = "/payments/paynow/webhook", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<ApiResponse<PaynowWebhookResult>> handlePaynowFormWebhook(
            @RequestParam Map<String, String> params) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Paynow webhook processed",
                paynowStudentService.handleWebhook(params)
        ));
    }

    /**
     * JSON webhook endpoint (same signature verification & transactional logic) for Postman / integration testing.
     */
    @PostMapping(value = "/payments/paynow/webhook", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse<PaynowWebhookResult>> handlePaynowJsonWebhook(
            @RequestBody Map<String, String> params) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Paynow webhook processed",
                paynowStudentService.handleWebhook(params)
        ));
    }

    @GetMapping("/payments/paynow/{reference}/status")
    @PreAuthorize(PORTAL_ROLES)
    public ResponseEntity<ApiResponse<PaynowStatusResponse>> getPaynowStatus(
            @PathVariable String reference,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Paynow payment status retrieved",
                paynowStudentService.getPaynowStatus(reference, currentUser.getId())
        ));
    }
}
