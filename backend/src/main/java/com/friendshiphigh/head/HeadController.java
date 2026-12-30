package com.friendshiphigh.head;

import com.friendshiphigh.auth.PasswordResetService;
import com.friendshiphigh.auth.PasswordResetService.AdminResetPasswordRequest;
import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.head.dto.HeadDtos.AssignStaffRoleRequest;
import com.friendshiphigh.head.dto.HeadDtos.AttendanceTodayResponse;
import com.friendshiphigh.head.dto.HeadDtos.CreateFolderRequest;
import com.friendshiphigh.head.dto.HeadDtos.CreateHeadStaffRequest;
import com.friendshiphigh.head.dto.HeadDtos.CreateHeadStudentRequest;
import com.friendshiphigh.head.dto.HeadDtos.CreateManagedTermRequest;
import com.friendshiphigh.head.dto.HeadDtos.DeputyDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.DirectoryResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadDocumentResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadFolderResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadSchoolProfileResponse;
import com.friendshiphigh.head.dto.HeadDtos.LateMarksFollowUpItem;
import com.friendshiphigh.head.dto.HeadDtos.ManagedTermItem;
import com.friendshiphigh.head.dto.HeadDtos.MarksProgressResponse;
import com.friendshiphigh.head.dto.HeadDtos.SchoolTargetItem;
import com.friendshiphigh.head.dto.HeadDtos.SchoolTargetsOverviewResponse;
import com.friendshiphigh.head.dto.HeadDtos.SendStaffReminderRequest;
import com.friendshiphigh.head.dto.HeadDtos.StaffDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffMemberResponse;
import com.friendshiphigh.head.dto.HeadDtos.StaffPerformanceItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffReminderResponse;
import com.friendshiphigh.head.dto.HeadDtos.StudentDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.ToggleTermLockRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateHeadSchoolProfileRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStaffStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStudentStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpsertSchoolTargetRequest;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/v1/head")
@RequiredArgsConstructor
public class HeadController {

    private static final String HEAD_ONLY = "hasRole('HEAD')";
    private static final String HEAD_OR_DEPUTY = "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY')";
    private static final String REMINDER_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN')";

    private final HeadService headService;
    private final PasswordResetService passwordResetService;

    private static boolean isHead(CustomUserDetails user) {
        return user != null && user.getRoles().contains("HEAD");
    }

    private static String resolveFolderScope(CustomUserDetails user) {
        return isHead(user) ? "HEAD" : "DEPUTY";
    }

    @GetMapping("/folders")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<HeadFolderResponse>>> listFolders(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Folders retrieved",
                headService.listFolders(resolveFolderScope(currentUser))
        ));
    }

    @PostMapping("/folders")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<HeadFolderResponse>> createFolder(
            @Valid @RequestBody CreateFolderRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Folder created",
                        headService.createFolder(request, currentUser.getId(), resolveFolderScope(currentUser))
                ));
    }

    @GetMapping("/folders/{id}/documents")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<HeadDocumentResponse>>> listFolderDocuments(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Folder documents retrieved",
                headService.listFolderDocuments(id, isHead(currentUser))
        ));
    }

    @PostMapping(value = "/folders/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<HeadDocumentResponse>> uploadDocument(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Document uploaded",
                        headService.uploadDocument(id, file, title, currentUser.getId(), isHead(currentUser))
                ));
    }

    @GetMapping("/documents/{documentId}/download")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<byte[]> downloadDocument(
            @PathVariable Long documentId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        HeadDocument doc = headService.getDocumentForDownload(documentId, isHead(currentUser));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(doc.getContentType()));
        headers.setContentDisposition(ContentDisposition.inline()
                .filename(doc.getFileName(), StandardCharsets.UTF_8)
                .build());
        headers.setContentLength(doc.getFileData().length);
        return new ResponseEntity<>(doc.getFileData(), headers, HttpStatus.OK);
    }

    @GetMapping("/staff")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<StaffMemberResponse>>> listStaff() {
        return ResponseEntity.ok(ApiResponse.ok("Staff list retrieved", headService.listStaffMembers()));
    }

    @PutMapping("/staff/{userId}/role")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<StaffMemberResponse>> assignStaffRole(
            @PathVariable Long userId,
            @Valid @RequestBody AssignStaffRoleRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Staff role updated",
                headService.assignStaffRole(userId, request, currentUser.getId(), isHead(currentUser))
        ));
    }

    @PostMapping("/staff/{userId}/reset-password")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<String>> resetStaffPassword(
            @PathVariable Long userId,
            @Valid @RequestBody AdminResetPasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        String msg = passwordResetService.adminResetPassword(userId, request.newPassword(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.ok(msg, msg));
    }

    @GetMapping("/marks-progress")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<MarksProgressResponse>> getMarksProgress() {
        return ResponseEntity.ok(ApiResponse.ok("Marks progress retrieved", headService.getMarksProgress()));
    }

    @GetMapping("/dashboard")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<HeadDashboardResponse>> getDashboard() {
        return ResponseEntity.ok(ApiResponse.ok("School dashboard retrieved", headService.getHeadDashboard()));
    }

    @GetMapping("/deputy-dashboard")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<DeputyDashboardResponse>> getDeputyDashboard() {
        return ResponseEntity.ok(ApiResponse.ok("Deputy Head dashboard retrieved", headService.getDeputyDashboard()));
    }

    @GetMapping("/directory")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<DirectoryResponse>> getDirectory() {
        return ResponseEntity.ok(ApiResponse.ok("Staff & students directory retrieved", headService.getDirectory()));
    }

    @GetMapping("/attendance-today")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<AttendanceTodayResponse>> getAttendanceToday() {
        return ResponseEntity.ok(ApiResponse.ok("Attendance today retrieved", headService.getAttendanceToday()));
    }

    @PostMapping("/students")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<StudentDirectoryItem>> createStudent(
            @Valid @RequestBody CreateHeadStudentRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Student added", headService.createStudentFromHead(request, currentUser.getId())));
    }

    @PostMapping("/staff")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<StaffDirectoryItem>> createStaff(
            @Valid @RequestBody CreateHeadStaffRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Staff member added",
                        headService.createStaffFromHead(request, currentUser.getId(), isHead(currentUser))
                ));
    }

    @PatchMapping("/staff/{id}/status")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<StaffDirectoryItem>> updateStaffStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStaffStatusRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Staff lifecycle status updated",
                headService.updateStaffStatus(id, request, currentUser.getId())
        ));
    }

    @PatchMapping("/students/{id}/status")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<StudentDirectoryItem>> updateStudentStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStudentStatusRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student lifecycle status updated",
                headService.updateStudentStatus(id, request, currentUser.getId())
        ));
    }

    // ------------------------------------------------------------------ Dedicated Manage Staff (Performance & Reminders)

    @GetMapping("/staff-performance")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<StaffPerformanceItem>>> getStaffPerformance() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Staff performance overview retrieved",
                headService.getStaffPerformance()
        ));
    }

    @PostMapping("/staff/{userId}/remind")
    @PreAuthorize(REMINDER_ROLES)
    public ResponseEntity<ApiResponse<StaffReminderResponse>> sendStaffReminder(
            @PathVariable Long userId,
            @Valid @RequestBody SendStaffReminderRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Reminder sent to staff member",
                        headService.sendStaffReminder(userId, request, currentUser.getId())
                ));
    }

    // ------------------------------------------------------------------ Manage School (Terms, Targets, Late Marks)

    @GetMapping("/terms")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<ManagedTermItem>>> listManagedTerms() {
        return ResponseEntity.ok(ApiResponse.ok("Terms retrieved", headService.listManagedTerms()));
    }

    @PostMapping("/terms")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<ManagedTermItem>> createManagedTerm(
            @Valid @RequestBody CreateManagedTermRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Term created", headService.createManagedTerm(request, currentUser.getId())));
    }

    @PatchMapping("/terms/{termId}/activate")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<ManagedTermItem>> activateManagedTerm(
            @PathVariable Long termId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Active term updated",
                headService.activateManagedTerm(termId, currentUser.getId(), isHead(currentUser))
        ));
    }

    @PatchMapping("/terms/{termId}/lock")
    @PreAuthorize(HEAD_ONLY)
    public ResponseEntity<ApiResponse<ManagedTermItem>> toggleTermLock(
            @PathVariable Long termId,
            @Valid @RequestBody ToggleTermLockRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                request.locked() ? "Term locked and closed" : "Term unlocked",
                headService.toggleTermLock(termId, request.locked(), currentUser.getId())
        ));
    }

    @GetMapping("/targets")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<SchoolTargetsOverviewResponse>> getSchoolTargets() {
        return ResponseEntity.ok(ApiResponse.ok("School targets retrieved", headService.getSchoolTargets()));
    }

    @PutMapping("/targets")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<SchoolTargetItem>> upsertSchoolTarget(
            @Valid @RequestBody UpsertSchoolTargetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Academic targets saved",
                headService.upsertSchoolTarget(request, currentUser.getId())
        ));
    }

    @GetMapping("/late-marks")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<List<LateMarksFollowUpItem>>> getLateMarksFollowUps() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Late marks follow-ups retrieved",
                headService.getLateMarksFollowUps()
        ));
    }

    // ------------------------------------------------------------------ School Profile & Active Term (Settings)

    @GetMapping("/school-profile")
    @PreAuthorize(HEAD_OR_DEPUTY)
    public ResponseEntity<ApiResponse<HeadSchoolProfileResponse>> getSchoolProfile() {
        return ResponseEntity.ok(ApiResponse.ok(
                "School profile retrieved",
                headService.getSchoolProfile()
        ));
    }

    @PatchMapping("/school-profile")
    @PreAuthorize(HEAD_ONLY)
    public ResponseEntity<ApiResponse<HeadSchoolProfileResponse>> updateSchoolProfile(
            @Valid @RequestBody UpdateHeadSchoolProfileRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "School settings updated",
                headService.updateSchoolProfile(request, currentUser.getId())
        ));
    }
}
