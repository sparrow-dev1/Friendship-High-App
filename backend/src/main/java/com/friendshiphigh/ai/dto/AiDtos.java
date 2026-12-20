package com.friendshiphigh.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class AiDtos {

    private AiDtos() {
    }

    public record ChatRequest(
            @NotBlank(message = "message is required")
            @Size(max = 2000, message = "message must be at most 2000 characters") String message
    ) {
    }

    public record ChatResponse(
            String reply,
            String model,
            boolean aiConfigured,
            List<String> contextScopesUsed,
            OffsetDateTime timestamp,
            boolean printable,
            String suggestedDocumentTitle,
            Long savedDocumentId,
            String savedDocumentFileName,
            String savedFolderName,
            String downloadPath
    ) {
        public ChatResponse(
                String reply,
                String model,
                boolean aiConfigured,
                List<String> contextScopesUsed,
                OffsetDateTime timestamp) {
            this(reply, model, aiConfigured, contextScopesUsed, timestamp, false, null, null, null, null, null);
        }
    }

    public record DepositSlipOcrResponse(
            boolean draftOnly,
            boolean aiConfigured,
            String warning,
            BigDecimal amount,
            String currency,
            String paymentMethod,
            String bankName,
            String bankReference,
            LocalDate depositDate,
            String studentNameHint,
            String admissionNumberHint,
            String notes
    ) {
    }

    public record EnrolmentFormOcrResponse(
            boolean draftOnly,
            boolean aiConfigured,
            String warning,
            String firstName,
            String lastName,
            LocalDate dateOfBirth,
            String gender,
            String address,
            String guardianFirstName,
            String guardianLastName,
            String guardianPhonePrimary,
            String guardianRelationship,
            String previousSchool,
            String streamHint,
            String notes
    ) {
    }

    public record MarkSheetRowDraft(
            String admissionNumber,
            String studentName,
            Long matchedEnrollmentId,
            String matchedAdmissionNumber,
            String matchedStudentName,
            boolean matched,
            BigDecimal rawScore,
            boolean isAbsent,
            Double confidence,
            String warning
    ) {
    }

    public record MarkSheetOcrResponse(
            Long assessmentId,
            String assessmentName,
            BigDecimal maxScore,
            boolean draftOnly,
            boolean aiConfigured,
            String warning,
            int totalExtracted,
            int matchedCount,
            List<MarkSheetRowDraft> rows
    ) {
    }

    public record DraftReportCommentRequest(
            @NotNull(message = "enrollmentId is required") Long enrollmentId,
            @Size(max = 50, message = "tone must be at most 50 characters") String tone
    ) {
    }

    public record DraftReportCommentResponse(
            Long enrollmentId,
            String studentName,
            String termName,
            String className,
            String tone,
            String draftComment,
            List<String> absentOrMissingFlags,
            boolean aiConfigured,
            String model,
            OffsetDateTime generatedAt
    ) {
    }
}
