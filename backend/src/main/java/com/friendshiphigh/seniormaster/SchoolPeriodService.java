package com.friendshiphigh.seniormaster;

import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.GenerateSchoolPeriodsRequest;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.SchoolPeriodInput;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.SchoolPeriodResponse;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.UpsertSchoolPeriodsRequest;
import com.friendshiphigh.tenancy.TenantContext;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SchoolPeriodService {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final Set<String> VALID_TYPES = Set.of("LESSON", "BREAK", "LUNCH", "ASSEMBLY", "FREE");

    private final SchoolPeriodRepository schoolPeriodRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final EntityManager entityManager;

    @Transactional(readOnly = true)
    public List<SchoolPeriodResponse> listPeriods() {
        Long schoolId = requireSchoolId();
        List<SchoolPeriod> periods = schoolPeriodRepository
                .findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId);
        return toResponses(periods);
    }

    @Transactional
    public List<SchoolPeriodResponse> savePeriods(UpsertSchoolPeriodsRequest request) {
        Long schoolId = requireSchoolId();
        if (request.periods() != null && !request.periods().isEmpty()) {
            List<SchoolPeriod> built = new ArrayList<>();
            int idx = 1;
            for (SchoolPeriodInput item : request.periods()) {
                LocalTime start = parseTime(item.startTime(), "startTime");
                LocalTime end = parseTime(item.endTime(), "endTime");
                if (!end.isAfter(start)) {
                    throw new BadRequestException("End time must be after start time for '" + item.label() + "'.");
                }
                String type = normalizeType(item.periodType());
                int order = item.sortOrder() != null ? item.sortOrder() : idx;
                built.add(SchoolPeriod.builder()
                        .schoolId(schoolId)
                        .label(item.label().trim())
                        .startTime(start)
                        .endTime(end)
                        .periodType(type)
                        .sortOrder(order)
                        .build());
                idx++;
            }
            replaceAllForSchool(schoolId, built);
            return listPeriods();
        }

        // Single period create/update
        if (request.label() == null || request.label().isBlank()) {
            throw new BadRequestException("Period label is required.");
        }
        LocalTime start = parseTime(request.startTime(), "startTime");
        LocalTime end = parseTime(request.endTime(), "endTime");
        if (!end.isAfter(start)) {
            throw new BadRequestException("End time must be after start time.");
        }
        String type = normalizeType(request.periodType() != null ? request.periodType() : "LESSON");

        SchoolPeriod entity;
        if (request.id() != null) {
            entity = schoolPeriodRepository.findByIdAndSchoolId(request.id(), schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("School period not found: " + request.id()));
        } else {
            int nextOrder = schoolPeriodRepository
                    .findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId)
                    .stream()
                    .mapToInt(SchoolPeriod::getSortOrder)
                    .max()
                    .orElse(0) + 1;
            entity = SchoolPeriod.builder()
                    .schoolId(schoolId)
                    .sortOrder(request.sortOrder() != null ? request.sortOrder() : nextOrder)
                    .build();
        }

        entity.setLabel(request.label().trim());
        entity.setStartTime(start);
        entity.setEndTime(end);
        entity.setPeriodType(type);
        if (request.sortOrder() != null) {
            entity.setSortOrder(request.sortOrder());
        }
        schoolPeriodRepository.save(entity);
        return listPeriods();
    }

    @Transactional
    public List<SchoolPeriodResponse> generateSchedule(GenerateSchoolPeriodsRequest request) {
        Long schoolId = requireSchoolId();
        LocalTime dayStart = parseTime(request.startTime(), "startTime");
        LocalTime dayEnd = parseTime(request.endTime(), "endTime");
        if (!dayEnd.isAfter(dayStart)) {
            throw new BadRequestException("Closing time must be after start time.");
        }
        int lessonMins = request.lessonDurationMinutes();

        LocalTime assemblyStart = parseOptionalTime(request.assemblyStart());
        int assemblyMins = request.assemblyDurationMinutes() != null ? Math.max(5, request.assemblyDurationMinutes()) : 0;

        LocalTime breakStart = parseOptionalTime(request.breakStart());
        int breakMins = request.breakDurationMinutes() != null ? Math.max(5, request.breakDurationMinutes()) : 0;

        LocalTime lunchStart = parseOptionalTime(request.lunchStart());
        int lunchMins = request.lunchDurationMinutes() != null ? Math.max(10, request.lunchDurationMinutes()) : 0;

        List<SchoolPeriod> generated = new ArrayList<>();
        LocalTime cursor = dayStart;
        int sortOrder = 1;
        int lessonCount = 1;
        boolean assemblyAdded = false;
        boolean breakAdded = false;
        boolean lunchAdded = false;

        int guard = 0;
        while (cursor.isBefore(dayEnd) && guard++ < 40) {
            if (!assemblyAdded && assemblyStart != null && assemblyMins > 0 && !cursor.isBefore(assemblyStart)) {
                LocalTime blockEnd = minTime(cursor.plusMinutes(assemblyMins), dayEnd);
                if (blockEnd.isAfter(cursor)) {
                    generated.add(buildPeriod(schoolId, "Assembly", cursor, blockEnd, "ASSEMBLY", sortOrder++));
                    cursor = blockEnd;
                }
                assemblyAdded = true;
                continue;
            }
            if (!breakAdded && breakStart != null && breakMins > 0 && !cursor.isBefore(breakStart)) {
                LocalTime blockEnd = minTime(cursor.plusMinutes(breakMins), dayEnd);
                if (blockEnd.isAfter(cursor)) {
                    generated.add(buildPeriod(schoolId, "Break", cursor, blockEnd, "BREAK", sortOrder++));
                    cursor = blockEnd;
                }
                breakAdded = true;
                continue;
            }
            if (!lunchAdded && lunchStart != null && lunchMins > 0 && !cursor.isBefore(lunchStart)) {
                LocalTime blockEnd = minTime(cursor.plusMinutes(lunchMins), dayEnd);
                if (blockEnd.isAfter(cursor)) {
                    generated.add(buildPeriod(schoolId, "Lunch", cursor, blockEnd, "LUNCH", sortOrder++));
                    cursor = blockEnd;
                }
                lunchAdded = true;
                continue;
            }

            LocalTime nextEnd = cursor.plusMinutes(lessonMins);
            if (!nextEnd.isAfter(cursor)) {
                break;
            }
            // Clamp to upcoming break/lunch/dayEnd if a lesson would overlap significantly
            if (!breakAdded && breakStart != null && breakMins > 0 && cursor.isBefore(breakStart) && nextEnd.isAfter(breakStart)) {
                nextEnd = breakStart;
            } else if (!lunchAdded && lunchStart != null && lunchMins > 0 && cursor.isBefore(lunchStart) && nextEnd.isAfter(lunchStart)) {
                nextEnd = lunchStart;
            } else if (nextEnd.isAfter(dayEnd)) {
                nextEnd = dayEnd;
            }

            long actualMinutes = java.time.Duration.between(cursor, nextEnd).toMinutes();
            if (actualMinutes < 10) {
                cursor = nextEnd;
                continue;
            }

            generated.add(buildPeriod(
                    schoolId,
                    "Period " + lessonCount,
                    cursor,
                    nextEnd,
                    "LESSON",
                    sortOrder++
            ));
            lessonCount++;
            cursor = nextEnd;
        }

        if (generated.isEmpty()) {
            throw new BadRequestException("Could not generate any periods with the given start/end times.");
        }

        boolean replace = request.replaceExisting() == null || request.replaceExisting();
        if (replace) {
            replaceAllForSchool(schoolId, generated);
        } else {
            schoolPeriodRepository.saveAll(generated);
        }
        return listPeriods();
    }

    @Transactional
    public void deletePeriod(Long id, boolean force) {
        Long schoolId = requireSchoolId();
        SchoolPeriod period = schoolPeriodRepository.findByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School period not found: " + id));
        long activeCount = timetableSlotRepository.countByPeriodId(id);
        if (activeCount > 0 && !force) {
            throw new ConflictException(
                    "'" + period.getLabel() + "' is linked to " + activeCount
                            + " active timetable slot(s). Reassign or remove those slots first.");
        }
        if (activeCount > 0) {
            entityManager.createQuery("UPDATE TimetableSlot ts SET ts.period = null WHERE ts.period.id = :pid")
                    .setParameter("pid", id)
                    .executeUpdate();
        }
        schoolPeriodRepository.delete(period);
    }

    private void replaceAllForSchool(Long schoolId, List<SchoolPeriod> newPeriods) {
        entityManager.createQuery("UPDATE TimetableSlot ts SET ts.period = null WHERE ts.schoolId = :sid")
                .setParameter("sid", schoolId)
                .executeUpdate();
        schoolPeriodRepository.deleteBySchoolId(schoolId);
        schoolPeriodRepository.flush();
        schoolPeriodRepository.saveAll(newPeriods);
        schoolPeriodRepository.flush();

        // Re-link existing timetable_slots to new LESSON/FREE periods by lessonNumber
        List<SchoolPeriod> saved = schoolPeriodRepository.findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId);
        int lessonIdx = 1;
        for (SchoolPeriod sp : saved) {
            if (sp.isTeachable()) {
                entityManager.createQuery(
                        "UPDATE TimetableSlot ts SET ts.period = :period, ts.startTime = :st, ts.endTime = :et "
                                + "WHERE ts.schoolId = :sid AND ts.periodNumber = :pnum")
                        .setParameter("period", sp)
                        .setParameter("st", sp.getStartTime().format(HH_MM))
                        .setParameter("et", sp.getEndTime().format(HH_MM))
                        .setParameter("sid", schoolId)
                        .setParameter("pnum", lessonIdx)
                        .executeUpdate();
                lessonIdx++;
            }
        }
    }

    public static List<SchoolPeriodResponse> toResponses(List<SchoolPeriod> periods) {
        List<SchoolPeriodResponse> result = new ArrayList<>();
        int lessonIdx = 1;
        for (SchoolPeriod p : periods) {
            Integer lessonNumber = p.isTeachable() ? lessonIdx++ : null;
            result.add(new SchoolPeriodResponse(
                    p.getId(),
                    p.getSchoolId(),
                    p.getLabel(),
                    p.getStartTime().format(HH_MM),
                    p.getEndTime().format(HH_MM),
                    p.getPeriodType(),
                    p.getSortOrder(),
                    lessonNumber
            ));
        }
        return result;
    }

    private static SchoolPeriod buildPeriod(
            Long schoolId,
            String label,
            LocalTime start,
            LocalTime end,
            String type,
            int sortOrder) {
        return SchoolPeriod.builder()
                .schoolId(schoolId)
                .label(label)
                .startTime(start)
                .endTime(end)
                .periodType(type)
                .sortOrder(sortOrder)
                .build();
    }

    private static Long requireSchoolId() {
        Long schoolId = TenantContext.resolveCurrentSchoolIdOrNull();
        if (schoolId == null) {
            throw new BadRequestException("Active school context is required for bell schedule operations.");
        }
        return schoolId;
    }

    private static String normalizeType(String raw) {
        if (raw == null || raw.isBlank()) {
            return "LESSON";
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        if (!VALID_TYPES.contains(norm)) {
            throw new BadRequestException("Invalid periodType '" + raw + "'. Must be LESSON, BREAK, LUNCH, ASSEMBLY, or FREE.");
        }
        return norm;
    }

    private static LocalTime parseTime(String raw, String fieldName) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException(fieldName + " is required (format HH:mm).");
        }
        String cleaned = raw.trim();
        try {
            if (cleaned.length() == 4 && cleaned.charAt(1) == ':') {
                cleaned = "0" + cleaned;
            }
            return LocalTime.parse(cleaned.length() > 5 ? cleaned.substring(0, 5) : cleaned, HH_MM);
        } catch (DateTimeParseException ex) {
            throw new BadRequestException("Invalid " + fieldName + " '" + raw + "'. Use HH:mm (e.g. 07:30).");
        }
    }

    private static LocalTime parseOptionalTime(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return parseTime(raw, "time");
    }

    private static LocalTime minTime(LocalTime a, LocalTime b) {
        return a.isBefore(b) ? a : b;
    }
}
