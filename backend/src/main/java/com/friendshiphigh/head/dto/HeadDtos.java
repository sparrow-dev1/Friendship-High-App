package com.friendshiphigh.head.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public final class HeadDtos {

    private HeadDtos() {
    }

    public record CreateFolderRequest(
            @NotBlank(message = "Folder name is required")
            @Size(max = 120, message = "Folder name must be at most 120 characters") String name,
            @Size(max = 500, message = "Description must be at most 500 characters") String description
    ) {
    }

    public record HeadFolderResponse(
            Long id,
            String name,
            String description,
            long documentCount,
            OffsetDateTime createdAt,
            String scope,
            boolean readOnly
    ) {
    }

    public record HeadDocumentResponse(
            Long id,
            Long folderId,
            String folderName,
            String title,
            String fileName,
            String contentType,
            long fileSize,
            String uploadedByName,
            OffsetDateTime createdAt
    ) {
    }

    public record StaffMemberResponse(
            Long id,
            String username,
            String fullName,
            String email,
            String phoneNumber,
            boolean active,
            List<String> roles,
            String leadershipTitle
    ) {
        public StaffMemberResponse(
                Long id,
                String username,
                String fullName,
                String email,
                String phoneNumber,
                boolean active,
                List<String> roles) {
            this(id, username, fullName, email, phoneNumber, active, roles, null);
        }
    }

    public record AssignStaffRoleRequest(
            @NotBlank(message = "Role is required") String role,
            String leadershipTitle
    ) {
    }

    public record SubjectMarksProgressItem(
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectName,
            int exerciseAssessmentsCount,
            long exerciseMarksEntered,
            long exerciseMarksExpected,
            int exerciseCompletionPct,
            int endOfTermAssessmentsCount,
            long endOfTermMarksEntered,
            long endOfTermMarksExpected,
            int endOfTermCompletionPct,
            int overallCompletionPct
    ) {
    }

    public record MarksProgressResponse(
            Long termId,
            String termName,
            String academicYearName,
            int totalClasses,
            int totalStaff,
            int activeStudents,
            int overallCompletionPct,
            int exerciseCompletionPct,
            int endOfTermCompletionPct,
            int exerciseAssessmentsTotal,
            int endOfTermAssessmentsTotal,
            List<SubjectMarksProgressItem> breakdown
    ) {
    }

    // ------------------------------------------------------------------ School Head & Deputy Shared Home & Drill-Downs

    public record WeightedProgressComponent(
            String key,
            String label,
            int scorePct,
            int weightPct,
            String sourceLabel,
            boolean readOnly
    ) {
    }

    public record ClassProgressBarItem(
            Long classId,
            String className,
            String shortLabel,
            int formLevel,
            int progressPct
    ) {
    }

    public record FormProgressGroup(
            int formLevel,
            String formLabel,
            List<ClassProgressBarItem> classes
    ) {
    }

    public record AttendanceSummaryCount(
            int present,
            int absent,
            int total
    ) {
    }

    public record HeadNotificationItem(
            String id,
            String title,
            String subtitle,
            String category,
            String timestamp
    ) {
    }

    public record HeadDashboardResponse(
            String termName,
            String academicYearName,
            int schoolProgressPct,
            List<WeightedProgressComponent> progressComponents,
            int staffCount,
            int studentCount,
            AttendanceSummaryCount studentAttendanceToday,
            AttendanceSummaryCount staffAttendanceToday,
            List<FormProgressGroup> formProgressGroups,
            List<HeadNotificationItem> notifications,
            int lateMarksCount,
            int passRateTargetPct,
            int attendanceTargetPct,
            int exerciseTargetPct,
            Map<String, List<ClassProgressBarItem>> metricClassBreakdowns
    ) {
    }

    public record StaffDirectoryItem(
            Long userId,
            String ecNumber,
            String fullName,
            String username,
            String email,
            String department,
            List<String> subjects,
            List<String> assignedClasses,
            List<String> roles,
            int performancePct,
            int workAttendancePct,
            boolean active,
            String employmentType,
            String status,
            String endDate,
            String institution,
            Long mentorStaffId,
            String mentorStaffName,
            String phoneNumber
    ) {
    }

    public record StudentDirectoryItem(
            Long studentId,
            Long enrollmentId,
            String studentCode,
            String fullName,
            String className,
            int formLevel,
            int performancePct,
            int attendancePct,
            String status,
            String transferSchool,
            String effectiveDate
    ) {
    }

    public record DirectoryResponse(
            List<StaffDirectoryItem> staff,
            List<StudentDirectoryItem> students
    ) {
    }

    public record AttendancePersonItem(
            Long id,
            String code,
            String fullName,
            String subtitle,
            String status,
            String checkInMethod,
            String checkInTime
    ) {
    }

    public record RecentAttendanceAction(
            String id,
            String actorName,
            String actionText,
            String timestamp,
            String method
    ) {
    }

    public record AttendanceTodayResponse(
            String date,
            double schoolLatitude,
            double schoolLongitude,
            int geofenceRadiusMeters,
            AttendanceSummaryCount studentSummary,
            AttendanceSummaryCount staffSummary,
            List<AttendancePersonItem> presentStudents,
            List<AttendancePersonItem> absentStudents,
            List<AttendancePersonItem> presentStaff,
            List<AttendancePersonItem> absentStaff,
            List<RecentAttendanceAction> recentActions
    ) {
    }

    public record CreateHeadStudentRequest(
            @NotBlank(message = "First name is required")
            @Size(max = 100) String firstName,
            @NotBlank(message = "Surname is required")
            @Size(max = 100) String lastName,
            @NotNull(message = "Class selection is required")
            Long classId,
            @Size(max = 30) String studentId,
            @Size(max = 20) String gender,
            @Size(max = 100) String parentFirstName,
            @Size(max = 100) String parentLastName,
            @Size(max = 150) String parentName,
            @NotBlank(message = "Parent phone number is required")
            @Size(max = 30) String parentPhone
    ) {
    }

    public record CreateHeadStaffRequest(
            @NotBlank(message = "Full name is required")
            @Size(max = 150) String fullName,
            @NotBlank(message = "Phone number is required")
            @Size(max = 30) String phoneNumber,
            @Size(max = 50) String ecNumber,
            @Size(max = 100) String department,
            @Size(max = 150) String specialization,
            @Size(max = 50) String role,
            @Size(max = 30) String leadershipTitle,
            @Size(max = 30) String employmentType,
            @Size(max = 150) String institution,
            String endDate,
            Long mentorStaffId
    ) {
    }

    public record UpdateStaffStatusRequest(
            @NotBlank(message = "Status is required") String status,
            String endDate,
            Long handoverToUserId
    ) {
    }

    public record UpdateStudentStatusRequest(
            @NotBlank(message = "Status is required") String status,
            @Size(max = 200) String transferSchool,
            String effectiveDate
    ) {
    }

    // ------------------------------------------------------------------ Dedicated Manage Staff (Performance & Reminders)

    public record StaffPerformanceItem(
            Long userId,
            String fullName,
            String roleLabel,
            String department,
            List<String> classesAndSubjects,
            int passRatePct,
            int exercisesSubmittedPct,
            int overdueMarksCount,
            int attendancePct,
            int overallScorePct,
            boolean underperforming,
            List<String> attentionFlags,
            String lastRemindedAt
    ) {
    }

    public record SendStaffReminderRequest(
            @Size(max = 40) String category,
            @NotBlank(message = "Reminder subject is required")
            @Size(max = 180) String subject,
            @NotBlank(message = "Reminder message is required")
            @Size(max = 1500) String message
    ) {
    }

    public record StaffReminderResponse(
            Long id,
            Long recipientUserId,
            String recipientName,
            String category,
            String subject,
            String message,
            String sentByName,
            String createdAt
    ) {
    }

    // ------------------------------------------------------------------ Manage School (Terms, Targets, Late Marks, School Profile)

    public record ManagedTermItem(
            Long id,
            Long academicYearId,
            String academicYearName,
            String name,
            LocalDate startDate,
            LocalDate endDate,
            boolean current,
            boolean locked
    ) {
    }

    public record CreateManagedTermRequest(
            @NotBlank(message = "Term name is required (e.g. Term 1)")
            @Size(max = 50) String name,
            @NotNull(message = "Start date is required") LocalDate startDate,
            @NotNull(message = "End date is required") LocalDate endDate,
            boolean current
    ) {
    }

    public record ToggleTermLockRequest(
            boolean locked
    ) {
    }

    public record SchoolTargetItem(
            Long id,
            Long classId,
            String className,
            int passRateTargetPct,
            int attendanceTargetPct,
            int exerciseTargetPct
    ) {
    }

    public record UpsertSchoolTargetRequest(
            Long classId,
            @Min(value = 1) @Max(value = 100) int passRateTargetPct,
            @Min(value = 1) @Max(value = 100) int attendanceTargetPct,
            @Min(value = 1) @Max(value = 100) int exerciseTargetPct
    ) {
    }

    public record SchoolTargetsOverviewResponse(
            SchoolTargetItem schoolDefault,
            List<SchoolTargetItem> classTargets
    ) {
    }

    public record LateMarksFollowUpItem(
            String id,
            Long classId,
            String className,
            Long subjectId,
            String subjectName,
            Long teacherUserId,
            String teacherName,
            String issueType,
            String title,
            String detail,
            int enteredCount,
            int expectedCount
    ) {
    }

    public record HeadSchoolProfileResponse(
            Long schoolId,
            String schoolName,
            String initials,
            String registrationNumber,
            String location,
            String primaryColor,
            int geofenceRadiusMeters,
            Long activeTermId,
            String activeTermName,
            String activeTermStartDate,
            String activeTermEndDate,
            boolean activeTermLocked
    ) {
    }

    public record UpdateHeadSchoolProfileRequest(
            @Pattern(regexp = "^[A-Za-z0-9]{2,10}$", message = "School initials must be 2–10 alphanumeric characters (e.g. FHS)")
            String initials,
            @Size(max = 255) String location
    ) {
    }

    // ------------------------------------------------------------------ Deputy Head Dashboard (Legacy Support)

    public record ClassRegisterStatusItem(
            Long classId,
            String className,
            boolean markedToday,
            int presentCount,
            int absentCount,
            String teacherName
    ) {
    }

    public record AttentionQueueItem(
            String id,
            String category,
            String title,
            String subtitle,
            String actionLabel
    ) {
    }

    public record DeputyDashboardResponse(
            String termName,
            String academicYearName,
            int registersMarkedCount,
            int totalClassesCount,
            int registerCompletionPct,
            List<ClassRegisterStatusItem> classRegisterStatuses,
            AttendanceSummaryCount staffAttendanceToday,
            AttendanceSummaryCount studentAttendanceToday,
            List<AttentionQueueItem> attentionItems,
            List<FormProgressGroup> formProgressGroups,
            List<HeadNotificationItem> notifications
    ) {
    }
}
