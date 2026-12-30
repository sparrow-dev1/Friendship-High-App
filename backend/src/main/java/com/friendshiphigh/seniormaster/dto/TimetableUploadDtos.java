package com.friendshiphigh.seniormaster.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class TimetableUploadDtos {

    private TimetableUploadDtos() {
    }

    public record TimetablePreviewRow(
            int rowIndex,
            String dayOfWeek,
            String rawPeriod,
            String rawStartTime,
            String rawEndTime,
            String rawClass,
            String rawSubject,
            String rawTeacher,
            Long matchedPeriodId,
            String matchedPeriodLabel,
            Integer matchedPeriodNumber,
            String startTime,
            String endTime,
            Long matchedClassId,
            String matchedClassName,
            Long matchedSubjectId,
            String matchedSubjectName,
            Long matchedTeacherId,
            String matchedTeacherName,
            String room,
            String status,
            String warning
    ) {
    }

    public record TimetableParsePreviewResponse(
            String fileName,
            int totalRows,
            int readyCount,
            int needsReviewCount,
            List<String> warnings,
            List<TimetablePreviewRow> rows
    ) {
    }

    public record BulkConfirmTimetableRow(
            @NotBlank(message = "dayOfWeek is required") String dayOfWeek,
            @NotNull(message = "periodId is required") Long periodId,
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            Long secondarySubjectId,
            Long teacherId,
            @Size(max = 50) String room
    ) {
    }

    public record BulkConfirmTimetableRequest(
            boolean replaceExisting,
            @NotEmpty(message = "At least one timetable row is required")
            @Valid List<BulkConfirmTimetableRow> rows
    ) {
    }

    public record BulkConfirmTimetableResponse(
            int savedCount,
            String message
    ) {
    }
}
