package com.friendshiphigh.teacher.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public final class TeacherMarksAiDtos {

    private TeacherMarksAiDtos() {
    }

    public record OcrMatchedRow(
            Long enrollmentId,
            String extractedName,
            String matchedStudentName,
            BigDecimal score,
            boolean absent,
            boolean matched
    ) {
    }

    public record OcrScanResponse(
            Long classId,
            String className,
            int totalExtracted,
            int matchedCount,
            boolean aiPowered,
            String message,
            List<OcrMatchedRow> rows
    ) {
    }

    public record DraftCommentRequest(
            @NotNull(message = "studentId is required") Long studentId,
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            BigDecimal score,
            BigDecimal maxScore,
            Integer exercisesLogged,
            Integer exercisesTarget,
            Integer attendancePct
    ) {
    }

    public record DraftCommentResponse(
            String studentName,
            String subjectName,
            String comment,
            boolean aiPowered
    ) {
    }

    public record AnalyzeEntryItem(
            String studentName,
            BigDecimal score,
            boolean absent
    ) {
    }

    public record AnalyzeClassRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            String assessmentName,
            BigDecimal maxScore,
            @Valid List<AnalyzeEntryItem> entries
    ) {
    }

    public record AtRiskLearnerItem(
            String studentName,
            int scorePct
    ) {
    }

    public record AnalyzeClassResponse(
            String className,
            String subjectName,
            int gradedCount,
            int passRatePct,
            int averagePct,
            List<AtRiskLearnerItem> belowFiftyLearners,
            int exercisesLoggedWeek,
            int exercisesTargetWeek,
            String exerciseGapNote,
            String summary,
            boolean aiPowered
    ) {
    }
}
