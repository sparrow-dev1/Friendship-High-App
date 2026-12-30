package com.friendshiphigh.admin;

import com.friendshiphigh.admin.AdminDtos.RegisterSchoolRequest;
import com.friendshiphigh.admin.AdminDtos.RegisterSchoolResponse;
import com.friendshiphigh.admin.AdminDtos.SchoolDetailResponse;
import com.friendshiphigh.admin.AdminDtos.SchoolSummaryItem;
import com.friendshiphigh.admin.AdminDtos.UpdateSchoolRequest;
import com.friendshiphigh.admin.AdminDtos.UpdateSchoolStatusRequest;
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
@RequestMapping("/api/v1/admin/schools")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'ADMIN')")
@RequiredArgsConstructor
public class AdminSchoolController {

    private final AdminService adminService;

    @PostMapping
    public ResponseEntity<ApiResponse<RegisterSchoolResponse>> registerSchool(
            @Valid @RequestBody RegisterSchoolRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                "School registered and Head account provisioned",
                adminService.registerSchool(request, currentUser.getId())
        ));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<SchoolSummaryItem>>> listSchools() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Schools directory retrieved",
                adminService.listSchools()
        ));
    }

    @GetMapping("/{schoolId}")
    public ResponseEntity<ApiResponse<SchoolDetailResponse>> getSchoolDetail(
            @PathVariable Long schoolId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String role) {
        return ResponseEntity.ok(ApiResponse.ok(
                "School details retrieved",
                adminService.getSchoolDetail(schoolId, q, role)
        ));
    }

    @PatchMapping("/{schoolId}")
    public ResponseEntity<ApiResponse<SchoolSummaryItem>> updateSchool(
            @PathVariable Long schoolId,
            @Valid @RequestBody UpdateSchoolRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "School configuration updated",
                adminService.updateSchool(schoolId, request, currentUser.getId())
        ));
    }

    @PatchMapping("/{schoolId}/status")
    public ResponseEntity<ApiResponse<SchoolSummaryItem>> updateSchoolStatus(
            @PathVariable Long schoolId,
            @Valid @RequestBody UpdateSchoolStatusRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "School status updated",
                adminService.updateSchoolStatus(schoolId, request.status(), currentUser.getId())
        ));
    }
}

