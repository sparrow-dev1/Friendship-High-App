package com.friendshiphigh.academics;

import com.friendshiphigh.academics.dto.AcademicsDtos.CreateEnrollmentRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.EnrollmentResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermRolloverRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermRolloverResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TransferEnrollmentRequest;
import com.friendshiphigh.common.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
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

import java.util.List;

@RestController
@RequestMapping("/api/v1/enrollments")
@RequiredArgsConstructor
public class EnrollmentController {

    private static final String ADMIN_WRITE_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'SENIOR_MASTER', 'SENIOR_WOMAN')";
    private static final String STAFF_READ_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'SENIOR_MASTER', 'SENIOR_WOMAN', 'HOD', 'TEACHER', 'BURSAR')";

    private final EnrollmentService enrollmentService;

    @GetMapping
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<EnrollmentResponse>>> getRoster(
            @RequestParam(required = false) Long termId,
            @RequestParam(required = false) Long classId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Class roster retrieved",
                enrollmentService.getRoster(termId, classId)
        ));
    }

    @GetMapping("/student/{studentId}")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<EnrollmentResponse>>> getStudentHistory(
            @PathVariable Long studentId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student enrollment history retrieved",
                enrollmentService.getStudentEnrollmentHistory(studentId)
        ));
    }

    @PostMapping
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<EnrollmentResponse>> enrollStudent(
            @Valid @RequestBody CreateEnrollmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Student enrolled successfully", enrollmentService.enrollStudent(request)));
    }

    @PatchMapping("/{id}/transfer")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<EnrollmentResponse>> transferStudent(
            @PathVariable Long id,
            @Valid @RequestBody TransferEnrollmentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student transferred successfully",
                enrollmentService.transferStudent(id, request)
        ));
    }

    @PostMapping("/rollover")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<TermRolloverResponse>> rolloverTerm(
            @Valid @RequestBody TermRolloverRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Term rollover completed", enrollmentService.rolloverTerm(request)));
    }
}
