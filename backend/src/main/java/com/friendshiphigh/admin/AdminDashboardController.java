package com.friendshiphigh.admin;

import com.friendshiphigh.admin.AdminDtos.AdminCreateTicketRequest;
import com.friendshiphigh.admin.AdminDtos.AdminDashboardSummaryResponse;
import com.friendshiphigh.admin.AdminDtos.AdminOverviewResponse;
import com.friendshiphigh.admin.AdminDtos.AdminResolveRequest;
import com.friendshiphigh.admin.AdminDtos.AdminUpdateUserRequest;
import com.friendshiphigh.admin.AdminDtos.AdminUserItem;
import com.friendshiphigh.admin.AdminDtos.ChangeAdminPasswordRequest;
import com.friendshiphigh.admin.AdminDtos.PlatformStatusResponse;
import com.friendshiphigh.admin.AdminDtos.ResolveIssueRequest;
import com.friendshiphigh.admin.AdminDtos.ResolvePasswordResetRequest;
import com.friendshiphigh.admin.AdminDtos.SupportRequestItem;
import com.friendshiphigh.admin.AdminDtos.UpdatePlatformSettingsRequest;
import com.friendshiphigh.auth.PasswordResetService.AdminResetPasswordRequest;
import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'ADMIN')")
@RequiredArgsConstructor
public class AdminDashboardController {

    private final AdminService adminService;

    @GetMapping("/dashboard/summary")
    public ResponseEntity<ApiResponse<AdminDashboardSummaryResponse>> getDashboardSummary(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Platform dashboard summary retrieved",
                adminService.getDashboardSummary(currentUser.getId())
        ));
    }

    @GetMapping("/overview")
    public ResponseEntity<ApiResponse<AdminOverviewResponse>> getOverview(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Admin overview retrieved",
                adminService.getOverview(currentUser.getId())
        ));
    }

    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<List<SupportRequestItem>>> listRequests(
            @RequestParam(required = false) Long schoolId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String type) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Support requests retrieved",
                adminService.listRequests(schoolId, status, type)
        ));
    }

    @PostMapping("/requests")
    public ResponseEntity<ApiResponse<SupportRequestItem>> createRequest(
            @Valid @RequestBody AdminCreateTicketRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                "Support ticket created",
                adminService.createAdminTicket(request, currentUser.getId())
        ));
    }

    @PatchMapping("/requests/{id}/resolve")
    public ResponseEntity<ApiResponse<SupportRequestItem>> resolveRequest(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) AdminResolveRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Request resolved",
                adminService.resolveRequestUnified(id, request, currentUser.getId())
        ));
    }

    @PostMapping("/requests/{id}/resolve-password")
    public ResponseEntity<ApiResponse<SupportRequestItem>> resolvePasswordResetLegacy(
            @PathVariable Long id,
            @Valid @RequestBody ResolvePasswordResetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Password reset completed",
                adminService.resolvePasswordReset(id, request, currentUser.getId())
        ));
    }

    @PostMapping("/requests/{id}/resolve")
    public ResponseEntity<ApiResponse<SupportRequestItem>> resolveIssueLegacy(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) ResolveIssueRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Support issue resolved",
                adminService.resolveIssue(id, request, currentUser.getId())
        ));
    }

    @GetMapping("/users")
    public ResponseEntity<ApiResponse<List<AdminUserItem>>> listUsers() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Users retrieved",
                adminService.listUsers()
        ));
    }

    @PostMapping("/users/{id}/reset-password")
    public ResponseEntity<ApiResponse<String>> resetUserPassword(
            @PathVariable Long id,
            @Valid @RequestBody AdminResetPasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Password reset successfully",
                adminService.resetUserPassword(id, request.newPassword(), currentUser.getId())
        ));
    }

    @PatchMapping("/users/{id}")
    public ResponseEntity<ApiResponse<AdminUserItem>> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody AdminUpdateUserRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "User account updated",
                adminService.updateUser(id, request, currentUser.getId())
        ));
    }

    @GetMapping("/platform/status")
    public ResponseEntity<ApiResponse<PlatformStatusResponse>> getPlatformStatus() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Platform status retrieved",
                adminService.getPlatformStatus()
        ));
    }

    @PatchMapping("/platform/settings")
    public ResponseEntity<ApiResponse<PlatformStatusResponse>> updatePlatformSettings(
            @Valid @RequestBody UpdatePlatformSettingsRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Platform settings updated",
                adminService.updatePlatformSettings(request, currentUser.getId())
        ));
    }

    @PostMapping("/profile/change-password")
    public ResponseEntity<ApiResponse<String>> changeOwnPassword(
            @Valid @RequestBody ChangeAdminPasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Password updated",
                adminService.changeOwnPassword(currentUser.getId(), request)
        ));
    }
}

