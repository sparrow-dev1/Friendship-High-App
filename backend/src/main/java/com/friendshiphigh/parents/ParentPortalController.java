package com.friendshiphigh.parents;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.parents.ParentPortalService.ParentDashboardResponse;
import com.friendshiphigh.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/parent")
@RequiredArgsConstructor
public class ParentPortalController {

    private final ParentPortalService parentPortalService;

    @GetMapping("/dashboard")
    @PreAuthorize("hasAnyRole('PARENT', 'HEAD', 'DEPUTY_HEAD', 'DEPUTY')")
    public ResponseEntity<ApiResponse<ParentDashboardResponse>> getDashboard(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Parent dashboard retrieved",
                parentPortalService.getParentDashboard(currentUser.getId())
        ));
    }
}
