package com.friendshiphigh.seniormaster.dto;

import com.friendshiphigh.head.dto.HeadDtos.FormProgressGroup;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;

public final class SeniorMasterDtos {

    private SeniorMasterDtos() {
    }

    public record UpsertExerciseTargetRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            @Min(value = 1, message = "weeklyTarget must be at least 1")
            @Max(value = 30, message = "weeklyTarget must be at most 30") int weeklyTarget,
            Integer monthlyTarget,
            Integer termlyTarget
    ) {
    }

    public record ExerciseTargetResponse(
            Long id,
            Long termId,
            String termName,
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectName,
            int weeklyTarget,
            int monthlyTarget,
            int termlyTarget,
            OffsetDateTime updatedAt
    ) {
    }

    public record UpsertTimetableSlotRequest(
            @NotNull(message = "classId is required") Long classId,
            @NotNull(message = "subjectId is required") Long subjectId,
            Long secondarySubjectId,
            Long teacherId,
            @NotBlank(message = "dayOfWeek is required") String dayOfWeek,
            Long periodId,
            @Min(value = 1, message = "periodNumber must be at least 1")
            @Max(value = 30, message = "periodNumber must be at most 30") int periodNumber,
            @Size(max = 50) String room
    ) {
    }

    public record TimetableSlotResponse(
            Long id,
            Long termId,
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectCode,
            String subjectName,
            Long secondarySubjectId,
            String secondarySubjectName,
            String displayCode,
            Long teacherId,
            String teacherName,
            String dayOfWeek,
            Long periodId,
            String periodLabel,
            int periodNumber,
            String startTime,
            String endTime,
            String room
    ) {
    }

    public record ExerciseProgressItem(
            Long targetId,
            Long classId,
            String className,
            int formLevel,
            Long subjectId,
            String subjectName,
            Long teacherUserId,
            String teacherName,
            int actualLogged,
            int targetCount,
            int progressPct,
            boolean behindTarget
    ) {
    }

    public record ExerciseProgressResponse(
            String period,
            String termName,
            String academicYearName,
            int overallProgressPct,
            int targetsCount,
            int activeClassesCount,
            int behindTargetCount,
            List<ExerciseProgressItem> items,
            List<FormProgressGroup> formProgressGroups
    ) {
    }

    public record TeacherOptionItem(
            Long userId,
            String fullName,
            String department
    ) {
    }

    // --------------------------------------------------------- Timetable Document Upload & Publish

    public record ParsedTimetableEntry(
            Long classId,
            String className,
            Long subjectId,
            String subjectName,
            Long secondarySubjectId,
            String secondarySubjectName,
            Long teacherId,
            String teacherName,
            String dayOfWeek,
            int periodNumber,
            String room,
            boolean matched,
            String warning
    ) {
    }

    public record TimetableUploadPreviewResponse(
            String fileName,
            int parsedCount,
            int matchedCount,
            List<String> warnings,
            List<ParsedTimetableEntry> entries
    ) {
    }

    public record PublishTimetableRequest(
            boolean replaceExisting,
            List<UpsertTimetableSlotRequest> entries
    ) {
    }

    public record PublishTimetableResponse(
            int publishedCount,
            int skippedCount,
            List<String> warnings
    ) {
    }

    // --------------------------------------------------------- Unified Class & Teacher Management

    public record ClassSubjectTeacherItem(
            Long allocationId,
            Long subjectId,
            String subjectCode,
            String subjectName,
            Long teacherUserId,
            Long teacherProfileId,
            String teacherName
    ) {
    }

    public record ManagedClassItem(
            Long id,
            int formLevel,
            String streamName,
            String displayName,
            int capacity,
            boolean active,
            Long classTeacherId,
            String classTeacherName,
            List<ClassSubjectTeacherItem> subjectTeachers,
            int targetsCount
    ) {
    }

    public record UpsertClassRequest(
            @Min(value = 1, message = "Form level must be between 1 and 6")
            @Max(value = 6, message = "Form level must be between 1 and 6") int formLevel,
            @NotBlank(message = "Stream name is required")
            @Size(max = 50) String streamName,
            @Size(max = 100) String displayName,
            Integer capacity,
            Long classTeacherId,
            Boolean active
    ) {
    }

    public record AssignSubjectTeacherRequest(
            @NotNull(message = "subjectId is required") Long subjectId,
            @NotNull(message = "teacherUserId is required") Long teacherUserId
    ) {
    }
}
