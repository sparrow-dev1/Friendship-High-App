package com.friendshiphigh.students.dto;

import com.friendshiphigh.academics.dto.AcademicsDtos.EnrollmentResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class StudentDtos {

    private StudentDtos() {
    }

    public record GuardianRequest(
            @NotBlank(message = "Guardian first name is required") String firstName,
            @NotBlank(message = "Guardian last name is required") String lastName,
            @NotBlank(message = "Guardian primary phone is required") String phonePrimary,
            String phoneSecondary,
            @Email(message = "Invalid guardian email address") String email,
            String nationalId,
            String address,
            String occupation,
            @NotBlank(message = "Relationship is required") String relationship,
            Boolean primaryContact
    ) {
    }

    public record GuardianResponse(
            Long parentId,
            String firstName,
            String lastName,
            String phonePrimary,
            String phoneSecondary,
            String email,
            String occupation,
            String relationship,
            boolean primaryContact
    ) {
    }

    public record RegisterStudentRequest(
            @NotBlank(message = "First name is required") String firstName,
            @NotBlank(message = "Last name is required") String lastName,
            String middleName,
            LocalDate dateOfBirth,
            String gender,
            String nationalId,
            String address,
            String medicalNotes,
            LocalDate admissionDate,
            @Valid GuardianRequest primaryGuardian,
            Long initialClassId,
            Long initialTermId,
            String enrollmentRemarks
    ) {
    }

    public record UpdateStudentRequest(
            @NotBlank(message = "First name is required") String firstName,
            @NotBlank(message = "Last name is required") String lastName,
            String middleName,
            LocalDate dateOfBirth,
            String gender,
            String nationalId,
            String address,
            String medicalNotes,
            String status
    ) {
    }

    public record StudentResponse(
            Long id,
            String admissionNumber,
            String firstName,
            String lastName,
            String middleName,
            LocalDate dateOfBirth,
            String gender,
            String nationalId,
            String address,
            String medicalNotes,
            String status,
            LocalDate admissionDate,
            OffsetDateTime createdAt,
            List<GuardianResponse> guardians,
            EnrollmentResponse initialEnrollment
    ) {
    }

    public record NextStudentIdResponse(
            Long classId,
            String className,
            int formLevel,
            String classInitial,
            String schoolInitials,
            int nextSequence,
            String studentId
    ) {
    }
}
