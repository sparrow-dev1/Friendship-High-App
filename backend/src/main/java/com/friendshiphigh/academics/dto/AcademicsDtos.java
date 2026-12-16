package com.friendshiphigh.academics.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDate;
import java.util.List;

public final class AcademicsDtos {

    private AcademicsDtos() {
    }

    public record AcademicYearResponse(
            Long id,
            String yearName,
            LocalDate startDate,
            LocalDate endDate,
            boolean current
    ) {
    }

    public record CreateAcademicYearRequest(
            @NotBlank(message = "Year name is required") String yearName,
            @NotNull(message = "Start date is required") LocalDate startDate,
            @NotNull(message = "End date is required") LocalDate endDate,
            boolean current
    ) {
    }

    public record TermResponse(
            Long id,
            Long academicYearId,
            String academicYearName,
            String name,
            LocalDate startDate,
            LocalDate endDate,
            boolean current
    ) {
    }

    public record CreateTermRequest(
            @NotNull(message = "Academic year ID is required") Long academicYearId,
            @NotBlank(message = "Term name is required") String name,
            @NotNull(message = "Start date is required") LocalDate startDate,
            @NotNull(message = "End date is required") LocalDate endDate,
            boolean current
    ) {
    }

    public record SchoolClassResponse(
            Long id,
            Integer formLevel,
            String streamName,
            String displayName,
            Integer capacity,
            boolean active
    ) {
    }

    public record CreateClassRequest(
            @NotNull(message = "Form level is required") @Positive Integer formLevel,
            @NotBlank(message = "Stream name is required") String streamName,
            @NotBlank(message = "Display name is required") String displayName,
            @Positive Integer capacity
    ) {
    }

    public record SubjectResponse(
            Long id,
            String code,
            String name,
            String department,
            boolean active
    ) {
    }

    public record CreateSubjectRequest(
            @NotBlank(message = "Subject code is required") String code,
            @NotBlank(message = "Subject name is required") String name,
            String department
    ) {
    }

    public record TeacherProfileResponse(
            Long id,
            Long userId,
            String username,
            String fullName,
            String email,
            String employeeNumber,
            String phone,
            String department,
            String specialization,
            boolean active
    ) {
    }

    public record CreateTeacherProfileRequest(
            @NotNull(message = "User ID is required") Long userId,
            String employeeNumber,
            String phone,
            String department,
            String specialization
    ) {
    }

    public record TeacherAllocationResponse(
            Long id,
            Long teacherId,
            String teacherName,
            Long classId,
            String classDisplayName,
            Long subjectId,
            String subjectCode,
            String subjectName,
            Long academicYearId,
            String academicYearName
    ) {
    }

    public record CreateTeacherAllocationRequest(
            @NotNull(message = "Teacher ID is required") Long teacherId,
            @NotNull(message = "Class ID is required") Long classId,
            @NotNull(message = "Subject ID is required") Long subjectId,
            @NotNull(message = "Academic year ID is required") Long academicYearId
    ) {
    }

    public record EnrollmentResponse(
            Long id,
            Long studentId,
            String admissionNumber,
            String studentFullName,
            Long academicYearId,
            String academicYearName,
            Long termId,
            String termName,
            Long classId,
            String classDisplayName,
            String status,
            LocalDate enrolledDate,
            String remarks
    ) {
    }

    public record CreateEnrollmentRequest(
            @NotNull(message = "Student ID is required") Long studentId,
            @NotNull(message = "Class ID is required") Long classId,
            Long termId,
            String remarks
    ) {
    }

    public record TransferEnrollmentRequest(
            @NotNull(message = "Target class ID is required") Long targetClassId,
            String remarks
    ) {
    }

    public record TermRolloverRequest(
            @NotNull(message = "Source term ID is required") Long sourceTermId,
            @NotNull(message = "Target term ID is required") Long targetTermId,
            Long sourceClassId,
            Long targetClassId,
            List<Long> studentIds,
            String remarks
    ) {
    }

    public record TermRolloverResponse(
            Long sourceTermId,
            Long targetTermId,
            int enrolledCount,
            int skippedAlreadyEnrolledCount,
            List<EnrollmentResponse> enrollments
    ) {
    }
}
