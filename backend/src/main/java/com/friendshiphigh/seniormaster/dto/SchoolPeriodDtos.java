package com.friendshiphigh.seniormaster.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class SchoolPeriodDtos {

    private SchoolPeriodDtos() {
    }

    public record SchoolPeriodResponse(
            Long id,
            Long schoolId,
            String label,
            String startTime,
            String endTime,
            String periodType,
            int sortOrder,
            Integer lessonNumber
    ) {
    }

    public record SchoolPeriodInput(
            Long id,
            @NotBlank(message = "Period label is required")
            @Size(max = 60) String label,
            @NotBlank(message = "startTime is required (HH:mm)") String startTime,
            @NotBlank(message = "endTime is required (HH:mm)") String endTime,
            @NotBlank(message = "periodType is required") String periodType,
            Integer sortOrder
    ) {
    }

    public record UpsertSchoolPeriodsRequest(
            Long id,
            @Size(max = 60) String label,
            String startTime,
            String endTime,
            String periodType,
            Integer sortOrder,
            Boolean replaceExisting,
            @Valid List<SchoolPeriodInput> periods
    ) {
    }

    public record GenerateSchoolPeriodsRequest(
            @NotBlank(message = "startTime is required (HH:mm)") String startTime,
            @NotBlank(message = "endTime is required (HH:mm)") String endTime,
            @NotNull(message = "lessonDurationMinutes is required")
            @Min(value = 15, message = "Lesson duration must be at least 15 minutes")
            @Max(value = 120, message = "Lesson duration must be at most 120 minutes")
            Integer lessonDurationMinutes,
            String assemblyStart,
            Integer assemblyDurationMinutes,
            String breakStart,
            Integer breakDurationMinutes,
            String lunchStart,
            Integer lunchDurationMinutes,
            Boolean replaceExisting
    ) {
    }
}
