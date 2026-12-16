package com.friendshiphigh.attendance.dto;

import com.friendshiphigh.attendance.AttendanceStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class AttendanceDtos {

    private AttendanceDtos() {
    }

    public record AttendanceEntryRequest(
            @NotNull(message = "enrollmentId is required") Long enrollmentId,
            @NotNull(message = "status is required") AttendanceStatus status,
            @Size(max = 255, message = "remarks must be at most 255 characters") String remarks
    ) {
    }

    public record BulkAttendanceRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "termId is required") Long termId,
            @NotNull(message = "attendanceDate is required") LocalDate attendanceDate,
            @NotEmpty(message = "At least one attendance record is required")
            @Valid List<AttendanceEntryRequest> records
    ) {
    }

    public record AttendanceRecordResponse(
            Long id,
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            Long classId,
            String className,
            Long termId,
            LocalDate attendanceDate,
            AttendanceStatus status,
            String remarks,
            Long recordedById,
            String recordedByName,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt
    ) {
    }

    public record BulkAttendanceResponse(
            Long classId,
            String className,
            Long termId,
            String termName,
            LocalDate attendanceDate,
            int createdCount,
            int updatedCount,
            List<AttendanceRecordResponse> records
    ) {
    }

    public record AtRiskAbsenteeResponse(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            Long classId,
            String className,
            Long termId,
            String termName,
            long unexcusedAbsences,
            long totalDaysRecorded,
            LocalDate lastAbsenceDate
    ) {
    }

    public record StudentAttendanceSummaryResponse(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            Long classId,
            String className,
            Long termId,
            String termName,
            long totalDaysRecorded,
            long daysPresent,
            long daysLate,
            long daysAbsent,
            long daysExcused,
            List<AttendanceRecordResponse> records
    ) {
    }
}
