package com.friendshiphigh.admin;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record SupportRequestItem(
            Long id,
            Long schoolId,
            String schoolName,
            Long userId,
            String requestType,
            String requesterIdentifier,
            String requesterName,
            String category,
            String priority,
            String subject,
            String description,
            String status,
            String resolutionNote,
            String temporaryPassword,
            String resolvedByName,
            String resolvedAt,
            String createdAt
    ) {
    }

    public record AdminDashboardSummaryResponse(
            String adminName,
            long activeSchools,
            long trialSchools,
            long inactiveSchools,
            long totalSchools,
            long pendingPasswordResets,
            long openStaffIssues,
            long resolvedTickets,
            long totalActiveUsers,
            long totalUsers,
            boolean maintenanceMode,
            String maintenanceBanner,
            List<SupportRequestItem> recentOpenRequests
    ) {
    }

    public record AdminOverviewResponse(
            String adminName,
            long activeSchools,
            long totalSchools,
            long openPasswordResets,
            long openSupportIssues,
            long resolvedTotal,
            long totalUsers,
            long activeUsers,
            long inactiveUsers,
            List<SupportRequestItem> recentOpenRequests
    ) {
    }

    public record SchoolSummaryItem(
            Long id,
            String name,
            String initials,
            String registrationNumber,
            String schoolType,
            String location,
            Double latitude,
            Double longitude,
            int geofenceRadiusMeters,
            String primaryColor,
            String status,
            Integer maxUsers,
            Long headUserId,
            String headName,
            String headEmail,
            String headPhone,
            long headCount,
            long staffCount,
            long studentCount,
            long activeUsers,
            long totalUsers,
            long openTickets,
            String createdAt
    ) {
    }

    public record RegisterSchoolRequest(
            @NotBlank(message = "School name is required")
            @Size(max = 180) String name,
            @NotBlank(message = "School initials are required (e.g. FHS)")
            @Pattern(regexp = "^[A-Za-z0-9]{2,10}$", message = "School initials must be 2–10 alphanumeric characters (e.g. FHS)")
            String initials,
            @NotBlank(message = "Registration number is required")
            @Size(max = 60) String registrationNumber,
            @Size(max = 30) String schoolType,
            @Size(max = 255) String location,
            @DecimalMin(value = "-90.0", message = "Latitude must be between -90 and 90")
            @DecimalMax(value = "90.0", message = "Latitude must be between -90 and 90")
            Double latitude,
            @DecimalMin(value = "-180.0", message = "Longitude must be between -180 and 180")
            @DecimalMax(value = "180.0", message = "Longitude must be between -180 and 180")
            Double longitude,
            @Min(value = 10, message = "Geofence radius must be at least 10 meters")
            @Max(value = 10000, message = "Geofence radius cannot exceed 10,000 meters")
            Integer geofenceRadiusMeters,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "primaryColor must be in #RRGGBB hex format")
            String primaryColor,
            @Size(max = 20) String status,
            Integer maxUsers,
            @NotBlank(message = "Head full name is required")
            @Size(max = 150) String headFullName,
            @Email(message = "Enter a valid Head email address")
            @Size(max = 150) String headEmail,
            @NotBlank(message = "Head phone number is required")
            @Size(max = 30) String headPhone,
            @Size(max = 50) String headStaffId
    ) {
    }

    public record UpdateSchoolRequest(
            @Size(max = 180) String name,
            @Pattern(regexp = "^[A-Za-z0-9]{2,10}$", message = "School initials must be 2–10 alphanumeric characters (e.g. FHS)")
            String initials,
            @Size(max = 30) String schoolType,
            @Size(max = 255) String location,
            @DecimalMin(value = "-90.0", message = "Latitude must be between -90 and 90")
            @DecimalMax(value = "90.0", message = "Latitude must be between -90 and 90")
            Double latitude,
            @DecimalMin(value = "-180.0", message = "Longitude must be between -180 and 180")
            @DecimalMax(value = "180.0", message = "Longitude must be between -180 and 180")
            Double longitude,
            @Min(value = 10, message = "Geofence radius must be at least 10 meters")
            @Max(value = 10000, message = "Geofence radius cannot exceed 10,000 meters")
            Integer geofenceRadiusMeters,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "primaryColor must be in #RRGGBB hex format")
            String primaryColor,
            @Size(max = 20) String status
    ) {
    }

    public record HeadActivationCredentials(
            Long userId,
            String fullName,
            String username,
            String email,
            String phoneNumber,
            String staffId,
            String temporaryPassword
    ) {
    }

    public record RegisterSchoolResponse(
            SchoolSummaryItem school,
            HeadActivationCredentials headCredentials
    ) {
    }

    public record SchoolStaffMemberItem(
            Long userId,
            String fullName,
            String username,
            String email,
            String phoneNumber,
            String staffId,
            String department,
            List<String> roles,
            String primaryRole,
            String leadershipTitle,
            boolean active
    ) {
    }

    public record SchoolStudentItem(
            Long studentId,
            String admissionNumber,
            String fullName,
            String gender,
            String className,
            String status,
            String guardianPhone
    ) {
    }

    public record SchoolDetailResponse(
            SchoolSummaryItem school,
            List<SchoolStaffMemberItem> staff,
            List<SchoolStudentItem> students
    ) {
    }

    public record UpdateSchoolStatusRequest(
            @NotBlank(message = "School status is required")
            @Size(max = 20) String status
    ) {
    }

    public record AdminCreateTicketRequest(
            @NotNull(message = "School ID is required")
            Long schoolId,
            Long userId,
            @Size(max = 150) String requesterIdentifier,
            @Size(max = 150) String requesterName,
            @Size(max = 30) String requestType,
            @Size(max = 60) String category,
            @Size(max = 20) String priority,
            @NotBlank(message = "Subject is required")
            @Size(max = 200) String subject,
            @Size(max = 2000) String description
    ) {
    }

    public record AdminResolveRequest(
            @Size(max = 100) String newPassword,
            @Size(max = 1000) String resolutionNote
    ) {
    }

    public record PlatformStatusResponse(
            String apiStatus,
            String databaseStatus,
            boolean paynowConfigured,
            boolean geminiConfigured,
            boolean maintenanceMode,
            String maintenanceBanner,
            int defaultGeofenceRadiusMeters,
            String defaultPrimaryColor,
            long activeSchools,
            long totalSchools,
            String serverTime
    ) {
    }

    public record UpdatePlatformSettingsRequest(
            Boolean maintenanceMode,
            @Size(max = 500) String maintenanceBanner,
            @Min(value = 10, message = "Default geofence radius must be at least 10 meters")
            @Max(value = 10000, message = "Default geofence radius cannot exceed 10,000 meters")
            Integer defaultGeofenceRadiusMeters,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Default theme color must be a 6-digit hex color (#RRGGBB)")
            String defaultPrimaryColor
    ) {
    }

    public record ChangeAdminPasswordRequest(
            @NotBlank(message = "Current password is required") String currentPassword,
            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 100, message = "New password must be at least 8 characters") String newPassword
    ) {
    }

    public record AdminUserItem(
            Long id,
            Long schoolId,
            String schoolName,
            String fullName,
            String username,
            String phoneNumber,
            String email,
            List<String> roles,
            String leadershipTitle,
            boolean active
    ) {
    }

    public record CreateSupportIssueRequest(
            @Size(max = 60) String category,
            @NotBlank(message = "Subject is required")
            @Size(max = 200) String subject,
            @Size(max = 2000) String description
    ) {
    }

    public record ResolveIssueRequest(
            @Size(max = 1000) String resolutionNote
    ) {
    }

    public record ResolvePasswordResetRequest(
            @NotBlank(message = "New temporary password is required")
            @Size(min = 6, max = 100, message = "Password must be at least 6 characters") String newPassword,
            @Size(max = 1000) String resolutionNote
    ) {
    }

    public record AdminUpdateUserRequest(
            @Size(max = 30) String phoneNumber,
            Boolean active,
            @Size(max = 50) String role
    ) {
    }
}
