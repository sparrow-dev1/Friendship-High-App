package com.friendshiphigh.head.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;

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
            List<String> roles
    ) {
    }

    public record AssignStaffRoleRequest(
            @NotBlank(message = "Role is required") String role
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

    // ------------------------------------------------------------------ School Head Home & Drill-Downs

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
            List<HeadNotificationItem> notifications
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
            @NotBlank(message = "Last name is required")
            @Size(max = 100) String lastName,
            @Size(max = 30) String studentId,
            @Size(max = 20) String gender,
            Long classId,
            @Size(max = 150) String parentName,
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

    // ------------------------------------------------------------------ Deputy Head Dashboard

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
