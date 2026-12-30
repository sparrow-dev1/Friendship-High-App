package com.friendshiphigh.teacher.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class TeacherHodDtos {

    private TeacherHodDtos() {
    }

    // ------------------------------------------------------------------ Leadership H.O.D. Assignment

    public record DepartmentItem(
            Long id,
            String code,
            String name,
            Long hodUserId,
            String hodName
    ) {
        public DepartmentItem(Long id, String code, String name) {
            this(id, code, name, null, null);
        }
    }

    public record CreateDepartmentRequest(
            @NotBlank(message = "Department name is required")
            @Size(max = 100) String name,
            @Size(max = 30) String code,
            Long hodUserId
    ) {
    }

    public record AssignHodRequest(
            @NotNull(message = "departmentId is required") Long departmentId,
            @NotNull(message = "isHod is required") Boolean isHod
    ) {
    }

    public record AssignHodResponse(
            Long staffUserId,
            String fullName,
            Long departmentId,
            String departmentName,
            boolean isHod
    ) {
    }

    // ------------------------------------------------------------------ Teacher Timetable & Home

    public record TeacherLessonItem(
            Long slotId,
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectCode,
            String subjectName,
            String displayCode,
            String dayOfWeek,
            int periodNumber,
            String startTime,
            String endTime,
            String room,
            boolean registerMarkedToday
    ) {
    }

    public record NextDueItem(
            String type,
            String title,
            String subtitle,
            Long classId,
            Long subjectId
    ) {
    }

    public record TeacherClassSummary(
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectCode,
            String subjectName,
            int studentCount,
            boolean registerMarkedToday,
            int exercisesLoggedWeek,
            int exercisesTargetWeek
    ) {
    }

    public record HomeroomClassItem(
            Long classId,
            String className,
            int formLevel,
            int studentCount,
            boolean registerMarkedToday
    ) {
    }

    public record AssignedSubjectItem(
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectCode,
            String subjectName,
            int studentCount,
            int exercisesLoggedWeek,
            int exercisesTargetWeek
    ) {
    }

    public record TeacherMyClassesResponse(
            List<HomeroomClassItem> homeroomClasses,
            List<AssignedSubjectItem> assignedSubjects
    ) {
    }

    public record TeacherTodayResponse(
            Long teacherUserId,
            String staffName,
            boolean isHod,
            Long departmentId,
            String departmentName,
            String todayDayOfWeek,
            boolean isWeekend,
            Integer currentPeriodNumber,
            TeacherLessonItem currentLesson,
            TeacherLessonItem nextLesson,
            Integer minutesUntilNext,
            List<TeacherLessonItem> todayLessons,
            List<TeacherLessonItem> weeklySlots,
            int registersMarkedToday,
            int totalAssignedClasses,
            int exercisesLoggedThisWeek,
            int exercisesTargetThisWeek,
            List<TeacherClassSummary> assignedClasses,
            List<NextDueItem> nextDue
    ) {
    }

    public record ClassStudentRow(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String fullName,
            String todayAttendanceStatus
    ) {
    }

    // ------------------------------------------------------------------ Teacher Registers, Exercises, Marks

    public record RegisterEntryItem(
            @NotNull Long enrollmentId,
            @NotBlank String status,
            @Size(max = 255) String remarks
    ) {
    }

    public record SaveRegisterRequest(
            @NotNull(message = "classId is required") Long classId,
            LocalDate attendanceDate,
            @NotEmpty(message = "entries are required") @Valid List<RegisterEntryItem> entries
    ) {
    }

    public record SaveRegisterResponse(
            Long classId,
            String className,
            LocalDate attendanceDate,
            int totalSaved,
            int presentCount,
            int absentCount
    ) {
    }

    public record StudentExerciseCommentItem(
            @NotNull Long enrollmentId,
            BigDecimal score,
            @Size(max = 500) String comment
    ) {
    }

    public record LogExerciseRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            @NotBlank(message = "title is required") @Size(max = 100) String title,
            @DecimalMin(value = "1") BigDecimal maxScore,
            @Size(max = 500) String classComment,
            @Valid List<StudentExerciseCommentItem> studentComments
    ) {
    }

    public record LogExerciseResponse(
            Long assessmentId,
            String title,
            String className,
            String subjectName,
            int commentsSaved,
            int weeklyActual,
            int weeklyTarget,
            int weeklyProgressPct
    ) {
    }

    public record StudentMarkEntryItem(
            @NotNull Long enrollmentId,
            BigDecimal rawScore,
            boolean absent,
            @Size(max = 500) String teacherComment
    ) {
    }

    public record RecordMarksRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            @NotBlank(message = "assessmentName is required") @Size(max = 100) String assessmentName,
            String assessmentType,
            @NotNull @DecimalMin(value = "1") BigDecimal maxScore,
            BigDecimal weightPercentage,
            @NotEmpty(message = "marks are required") @Valid List<StudentMarkEntryItem> marks
    ) {
    }

    public record RecordMarksResponse(
            Long assessmentId,
            String assessmentName,
            String className,
            String subjectName,
            int marksSaved,
            String status
    ) {
    }

    // ------------------------------------------------------------------ Teacher Geofenced GPS Attendance Check-In

    public record TeacherCheckInRequest(
            @NotNull(message = "latitude is required")
            @DecimalMin(value = "-90.0", message = "Latitude must be between -90 and 90")
            @DecimalMax(value = "90.0", message = "Latitude must be between -90 and 90")
            Double latitude,
            @NotNull(message = "longitude is required")
            @DecimalMin(value = "-180.0", message = "Longitude must be between -180 and 180")
            @DecimalMax(value = "180.0", message = "Longitude must be between -180 and 180")
            Double longitude
    ) {
    }

    public record TeacherCheckInResponse(
            boolean checkedIn,
            LocalDate checkinDate,
            OffsetDateTime checkedInAt,
            Integer distanceMeters,
            int geofenceRadiusMeters,
            boolean geofenceConfigured,
            Double schoolLatitude,
            Double schoolLongitude,
            String warning,
            String message
    ) {
    }

    // ------------------------------------------------------------------ H.O.D. Department Oversight

    public record HodTeacherProgressItem(
            Long teacherUserId,
            String fullName,
            String employeeNumber,
            int assignedClassesCount,
            int registersMarkedToday,
            int marksAssessmentsSubmitted,
            int exercisesLoggedWeek,
            int exercisesTargetWeek,
            int exerciseProgressPct,
            boolean needsReminder
    ) {
    }

    public record HodAssessmentReviewItem(
            Long assessmentId,
            String name,
            String className,
            String subjectName,
            String teacherName,
            String assessmentType,
            String status,
            int marksCount,
            OffsetDateTime createdAt
    ) {
    }

    public record DepartmentReportResponse(
            Long id,
            Long departmentId,
            String departmentName,
            String termName,
            String submittedByName,
            String title,
            String summary,
            String recommendations,
            String status,
            OffsetDateTime createdAt
    ) {
    }

    public record CreateDepartmentReportRequest(
            @NotBlank(message = "title is required") @Size(max = 180) String title,
            @NotBlank(message = "summary is required") String summary,
            String recommendations
    ) {
    }

    public record HodDepartmentOverviewResponse(
            Long departmentId,
            String departmentName,
            String termName,
            int teachersCount,
            int deptRegistersMarkedToday,
            int deptTotalClasses,
            int deptRegisterCompletionPct,
            int deptMarksSubmittedCount,
            int deptExerciseProgressPct,
            List<HodTeacherProgressItem> teachers,
            List<HodAssessmentReviewItem> pendingAssessments,
            List<DepartmentReportResponse> recentReports
    ) {
    }
}
