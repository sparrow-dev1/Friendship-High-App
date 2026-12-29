package com.friendshiphigh.admin;

import com.friendshiphigh.admin.AdminDtos.CreateSupportIssueRequest;
import com.friendshiphigh.admin.AdminDtos.SupportRequestItem;
import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/support")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @PostMapping("/issues")
    public ResponseEntity<ApiResponse<SupportRequestItem>> submitIssue(
            @Valid @RequestBody CreateSupportIssueRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                "Issue submitted to System Administrator",
                adminService.submitStaffIssue(currentUser.getId(), request)
        ));
    }

    @GetMapping("/my-issues")
    public ResponseEntity<ApiResponse<List<SupportRequestItem>>> listMyIssues(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Your support requests retrieved",
                adminService.listMyIssues(currentUser.getId())
        ));
    }
}
