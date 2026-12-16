package com.friendshiphigh.attendance;

import com.friendshiphigh.attendance.dto.AttendanceDtos.AtRiskAbsenteeResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.AttendanceRecordResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.BulkAttendanceRequest;
import com.friendshiphigh.attendance.dto.AttendanceDtos.BulkAttendanceResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.StudentAttendanceSummaryResponse;
import com.friendshiphigh.common.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/attendance")
@RequiredArgsConstructor
public class AttendanceController {

    private static final String ATTENDANCE_WRITE =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'HEAD')";
    private static final String ATTENDANCE_STAFF_READ =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'HEAD', 'GOVERNMENT')";
    private static final String ATTENDANCE_ENROLLMENT_READ = ATTENDANCE_STAFF_READ
            + " or (hasAnyRole('PARENT', 'STUDENT') and @marksAccessGuard.canViewEnrollment(#enrollmentId))";

    private final AttendanceService attendanceService;

    @PostMapping("/bulk")
    @PreAuthorize(ATTENDANCE_WRITE)
    public ResponseEntity<ApiResponse<BulkAttendanceResponse>> recordBulkAttendance(
            @Valid @RequestBody BulkAttendanceRequest request) {
        BulkAttendanceResponse result = attendanceService.recordBulkAttendance(request);
        return ResponseEntity.ok(ApiResponse.ok(
                "Attendance saved (" + result.createdCount() + " created, " + result.updatedCount() + " updated)",
                result
        ));
    }

    @GetMapping("/register")
    @PreAuthorize(ATTENDANCE_STAFF_READ)
    public ResponseEntity<ApiResponse<List<AttendanceRecordResponse>>> getClassRegister(
            @RequestParam Long classId,
            @RequestParam Long termId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Class attendance register retrieved",
                attendanceService.getClassRegister(classId, termId, date)
        ));
    }

    @GetMapping("/at-risk")
    @PreAuthorize(ATTENDANCE_STAFF_READ)
    public ResponseEntity<ApiResponse<List<AtRiskAbsenteeResponse>>> getAtRiskAbsentees(
            @RequestParam Long termId,
            @RequestParam(defaultValue = "3") int minAbsences) {
        return ResponseEntity.ok(ApiResponse.ok(
                "At-risk absentee alerts retrieved",
                attendanceService.getAtRiskAbsentees(termId, minAbsences)
        ));
    }

    @GetMapping("/enrollments/{enrollmentId}")
    @PreAuthorize(ATTENDANCE_ENROLLMENT_READ)
    public ResponseEntity<ApiResponse<StudentAttendanceSummaryResponse>> getStudentAttendance(
            @PathVariable Long enrollmentId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student attendance summary retrieved",
                attendanceService.getStudentAttendance(enrollmentId)
        ));
    }
}
