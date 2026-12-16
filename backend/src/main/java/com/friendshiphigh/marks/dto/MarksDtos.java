package com.friendshiphigh.marks.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.friendshiphigh.marks.AssessmentStatus;
import com.friendshiphigh.marks.AssessmentType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public final class MarksDtos {

    private MarksDtos() {
    }

    public record CreateAssessmentRequest(
            @NotNull(message = "academicYearId is required") Long academicYearId,
            @NotNull(message = "termId is required") Long termId,
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            @NotBlank(message = "name is required")
            @Size(max = 100, message = "name must be at most 100 characters") String name,
            @NotNull(message = "assessmentType is required") AssessmentType assessmentType,
            @NotNull(message = "maxScore is required")
            @DecimalMin(value = "0.01", message = "maxScore must be greater than 0")
            @DecimalMax(value = "9999.99", message = "maxScore must be at most 9999.99") BigDecimal maxScore,
            @NotNull(message = "weightPercentage is required")
            @DecimalMin(value = "0.01", message = "weightPercentage must be greater than 0")
            @DecimalMax(value = "100.00", message = "weightPercentage must be at most 100") BigDecimal weightPercentage
    ) {
    }

    public record AssessmentResponse(
            Long id,
            Long academicYearId,
            String academicYearName,
            Long termId,
            String termName,
            Long classId,
            String className,
            Long subjectId,
            String subjectCode,
            String subjectName,
            String name,
            AssessmentType assessmentType,
            BigDecimal maxScore,
            BigDecimal weightPercentage,
            AssessmentStatus status,
            Long createdById,
            String createdByName,
            Long approvedById,
            String approvedByName,
            OffsetDateTime approvedAt,
            OffsetDateTime createdAt
    ) {
    }

    public record StudentMarkEntryRequest(
            @NotNull(message = "enrollmentId is required") Long enrollmentId,
            @DecimalMin(value = "0.00", message = "rawScore cannot be negative") BigDecimal rawScore,
            @JsonAlias("isAbsent") boolean absent,
            @Size(max = 500, message = "teacherComment must be at most 500 characters") String teacherComment
    ) {
    }

    public record BulkMarksRequest(
            @JsonAlias("entries")
            @NotEmpty(message = "At least one mark entry is required")
            @Valid List<StudentMarkEntryRequest> marks
    ) {
    }

    public record StudentMarkResponse(
            Long id,
            Long assessmentId,
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            BigDecimal rawScore,
            boolean absent,
            BigDecimal percentage,
            String teacherComment,
            Long enteredById,
            String enteredByName,
            OffsetDateTime updatedAt
    ) {
    }

    public record BulkMarksResponse(
            Long assessmentId,
            String assessmentName,
            AssessmentStatus status,
            int createdCount,
            int updatedCount,
            List<StudentMarkResponse> marks
    ) {
    }

    public record ReopenAssessmentRequest(
            @Size(max = 500, message = "reason must be at most 500 characters") String reason
    ) {
    }

    public record UpdateTermReportCommentRequest(
            String formTeacherComment,
            String headComment,
            Boolean published
    ) {
    }

    public record TermReportCommentResponse(
            Long id,
            Long enrollmentId,
            String formTeacherComment,
            String headComment,
            boolean published,
            OffsetDateTime updatedAt
    ) {
    }

    public record AssessmentMarkBreakdown(
            Long assessmentId,
            String assessmentName,
            AssessmentType assessmentType,
            BigDecimal rawScore,
            BigDecimal maxScore,
            BigDecimal weightPercentage,
            BigDecimal weightedContribution,
            boolean absent,
            String teacherComment
    ) {
    }

    public record SubjectReportLine(
            Long subjectId,
            String subjectCode,
            String subjectName,
            BigDecimal weightedPercentage,
            BigDecimal totalWeightAssessed,
            String grade,
            String gradeDescriptor,
            List<AssessmentMarkBreakdown> assessments
    ) {
    }

    public record TermReportCardResponse(
            Long enrollmentId,
            Long studentId,
            String admissionNumber,
            String studentName,
            Long academicYearId,
            String academicYearName,
            Long termId,
            String termName,
            Long classId,
            String className,
            boolean published,
            Integer classPosition,
            Integer classSize,
            BigDecimal overallAverage,
            String overallGrade,
            long daysPresent,
            long daysAbsent,
            long daysLate,
            long daysExcused,
            long daysTotal,
            String formTeacherComment,
            String headComment,
            List<SubjectReportLine> subjects
    ) {
    }
}
