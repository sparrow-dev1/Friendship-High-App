package com.friendshiphigh.teacher;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.AssignHodRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.AssignHodResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.ClassStudentRow;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.CreateDepartmentReportRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.CreateDepartmentRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.DepartmentItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.DepartmentReportResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HodAssessmentReviewItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HodDepartmentOverviewResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.LogExerciseRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.LogExerciseResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.RecordMarksRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.RecordMarksResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.SaveRegisterRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.SaveRegisterResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherCheckInRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherCheckInResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherMyClassesResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherTodayResponse;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class TeacherHodController {

    private static final String LEADERSHIP_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN')";
    private static final String TEACHER_ROLES =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'DEPUTY', 'HEAD')";
    private static final String HOD_ROLES =
            "hasAnyRole('HOD', 'TEACHER')";

    private static final String STAFF_CHECKIN_ROLES =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'DEPUTY', 'HEAD', 'ACCOUNTANT', 'BURSAR', 'ACCOUNTS_CLERK', 'RECEPTIONIST')";

    private final TeacherHodService teacherHodService;

    // ------------------------------------------------------------------ Geofenced Staff GPS Attendance Check-In

    @GetMapping("/teacher/attendance/today")
    @PreAuthorize(STAFF_CHECKIN_ROLES)
    public ResponseEntity<ApiResponse<TeacherCheckInResponse>> getTodayAttendanceCheckIn(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Today's staff attendance status retrieved",
                teacherHodService.getTodayCheckInStatus(currentUser.getId())
        ));
    }

    @PostMapping("/teacher/attendance/check-in")
    @PreAuthorize(STAFF_CHECKIN_ROLES)
    public ResponseEntity<ApiResponse<TeacherCheckInResponse>> checkInAttendanceWithGps(
            @Valid @RequestBody TeacherCheckInRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        TeacherCheckInResponse result = teacherHodService.checkInWithGps(currentUser.getId(), request);
        return ResponseEntity.ok(ApiResponse.ok(result.message(), result));
    }

    // ------------------------------------------------------------------ Leadership H.O.D. Assignment

    @GetMapping("/leadership/departments")
    @PreAuthorize(LEADERSHIP_ROLES)
    public ResponseEntity<ApiResponse<List<DepartmentItem>>> listDepartments() {
        return ResponseEntity.ok(ApiResponse.ok("Departments retrieved", teacherHodService.listDepartments()));
    }

    @PostMapping("/leadership/departments")
    @PreAuthorize(LEADERSHIP_ROLES)
    public ResponseEntity<ApiResponse<DepartmentItem>> createDepartment(
            @Valid @RequestBody CreateDepartmentRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Department created",
                        teacherHodService.createDepartment(request, currentUser.getId())
                ));
    }

    @PatchMapping("/leadership/staff/{id}/assign-hod")
    @PreAuthorize(LEADERSHIP_ROLES)
    public ResponseEntity<ApiResponse<AssignHodResponse>> assignHod(
            @PathVariable Long id,
            @Valid @RequestBody AssignHodRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Department H.O.D. assignment updated",
                teacherHodService.assignHod(id, request, currentUser.getId())
        ));
    }

    // ------------------------------------------------------------------ Teacher Endpoints

    @GetMapping("/teacher/timetable/today")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<TeacherTodayResponse>> getTodayTimetable(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Teacher schedule retrieved",
                teacherHodService.getTodaySchedule(currentUser.getId())
        ));
    }

    @GetMapping("/teacher/my-classes")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<TeacherMyClassesResponse>> getMyClasses(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Homeroom classes and assigned subjects retrieved",
                teacherHodService.getMyClasses(currentUser.getId())
        ));
    }

    @GetMapping("/teacher/classes/{classId}/students")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<List<ClassStudentRow>>> getClassStudents(
            @PathVariable Long classId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Class students retrieved",
                teacherHodService.listClassStudents(classId, currentUser.getId())
        ));
    }

    @PostMapping("/teacher/registers")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<SaveRegisterResponse>> saveRegister(
            @Valid @RequestBody SaveRegisterRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Daily register saved",
                        teacherHodService.saveRegister(request, currentUser.getId())
                ));
    }

    @PostMapping("/teacher/exercises")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<LogExerciseResponse>> logExercise(
            @Valid @RequestBody LogExerciseRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Exercise logged",
                        teacherHodService.logExercise(request, currentUser.getId())
                ));
    }

    @PostMapping("/teacher/marks")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<RecordMarksResponse>> recordMarks(
            @Valid @RequestBody RecordMarksRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Marks recorded",
                        teacherHodService.recordMarks(request, currentUser.getId())
                ));
    }

    // ------------------------------------------------------------------ H.O.D. Department Oversight Endpoints

    @GetMapping("/hod/department/overview")
    @PreAuthorize(HOD_ROLES)
    public ResponseEntity<ApiResponse<HodDepartmentOverviewResponse>> getDepartmentOverview(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Department overview retrieved",
                teacherHodService.getHodDepartmentOverview(currentUser.getId())
        ));
    }

    @PostMapping("/hod/department/assessments/{assessmentId}/verify")
    @PreAuthorize(HOD_ROLES)
    public ResponseEntity<ApiResponse<HodAssessmentReviewItem>> verifyAssessment(
            @PathVariable Long assessmentId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment verified by H.O.D.",
                teacherHodService.verifyDepartmentAssessment(currentUser.getId(), assessmentId)
        ));
    }

    @PostMapping("/hod/department/reports")
    @PreAuthorize(HOD_ROLES)
    public ResponseEntity<ApiResponse<DepartmentReportResponse>> createDepartmentReport(
            @Valid @RequestBody CreateDepartmentReportRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Department term report submitted to Deputy Head and Head",
                        teacherHodService.createDepartmentReport(currentUser.getId(), request)
                ));
    }
}
