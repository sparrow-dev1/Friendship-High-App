package com.friendshiphigh.academics;

import com.friendshiphigh.academics.dto.AcademicsDtos.AcademicYearResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateAcademicYearRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateClassRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateSubjectRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTeacherAllocationRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTeacherProfileRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTermRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.SchoolClassResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.SubjectResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TeacherAllocationResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TeacherProfileResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermResponse;
import com.friendshiphigh.common.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/academics")
@RequiredArgsConstructor
public class AcademicsController {

    private static final String ADMIN_WRITE_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN')";
    private static final String STAFF_READ_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'HOD', 'TEACHER', 'BURSAR', 'ACCOUNTANT', 'RECEPTIONIST')";

    private final AcademicsService academicsService;

    @GetMapping("/years")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<AcademicYearResponse>>> getAcademicYears() {
        return ResponseEntity.ok(ApiResponse.ok("Academic years retrieved", academicsService.getAcademicYears()));
    }

    @PostMapping("/years")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<AcademicYearResponse>> createAcademicYear(
            @Valid @RequestBody CreateAcademicYearRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Academic year created", academicsService.createAcademicYear(request)));
    }

    @GetMapping("/terms")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<TermResponse>>> getTerms(
            @RequestParam(required = false) Long academicYearId) {
        return ResponseEntity.ok(ApiResponse.ok("Terms retrieved", academicsService.getTerms(academicYearId)));
    }

    @PostMapping("/terms")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<TermResponse>> createTerm(
            @Valid @RequestBody CreateTermRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Term created", academicsService.createTerm(request)));
    }

    @GetMapping("/classes")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<SchoolClassResponse>>> getClasses(
            @RequestParam(defaultValue = "true") boolean activeOnly) {
        return ResponseEntity.ok(ApiResponse.ok("Classes retrieved", academicsService.getClasses(activeOnly)));
    }

    @PostMapping("/classes")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<SchoolClassResponse>> createClass(
            @Valid @RequestBody CreateClassRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Class created", academicsService.createClass(request)));
    }

    @GetMapping("/subjects")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<SubjectResponse>>> getSubjects(
            @RequestParam(defaultValue = "true") boolean activeOnly) {
        return ResponseEntity.ok(ApiResponse.ok("Subjects retrieved", academicsService.getSubjects(activeOnly)));
    }

    @PostMapping("/subjects")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<SubjectResponse>> createSubject(
            @Valid @RequestBody CreateSubjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Subject created", academicsService.createSubject(request)));
    }

    @GetMapping("/teachers")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<TeacherProfileResponse>>> getTeachers() {
        return ResponseEntity.ok(ApiResponse.ok("Teachers retrieved", academicsService.getTeachers()));
    }

    @PostMapping("/teachers")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<TeacherProfileResponse>> createTeacherProfile(
            @Valid @RequestBody CreateTeacherProfileRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Teacher profile created", academicsService.createTeacherProfile(request)));
    }

    @GetMapping("/allocations")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<TeacherAllocationResponse>>> getTeacherAllocations(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long teacherId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Teacher allocations retrieved",
                academicsService.getTeacherAllocations(academicYearId, teacherId)
        ));
    }

    @PostMapping("/allocations")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<TeacherAllocationResponse>> allocateTeacher(
            @Valid @RequestBody CreateTeacherAllocationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Teacher allocated", academicsService.allocateTeacher(request)));
    }
}
