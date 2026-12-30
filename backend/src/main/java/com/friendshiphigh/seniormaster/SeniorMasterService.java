package com.friendshiphigh.seniormaster;

import com.friendshiphigh.academics.AcademicYear;
import com.friendshiphigh.academics.AcademicYearRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Subject;
import com.friendshiphigh.academics.SubjectRepository;
import com.friendshiphigh.academics.TeacherAllocation;
import com.friendshiphigh.academics.TeacherAllocationRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.head.dto.HeadDtos.ClassProgressBarItem;
import com.friendshiphigh.head.dto.HeadDtos.FormProgressGroup;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.AssignSubjectTeacherRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ClassSubjectTeacherItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ExerciseProgressItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ExerciseProgressResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ExerciseTargetResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ManagedClassItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.PublishTimetableRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.PublishTimetableResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TeacherOptionItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TimetableSlotResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TimetableUploadPreviewResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertClassRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertExerciseTargetRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertTimetableSlotRequest;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SeniorMasterService {

    private static final Set<String> VALID_DAYS = Set.of(
            "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"
    );

    private static final Map<Integer, String[]> PERIOD_TIMES = Map.of(
            1, new String[]{"07:15", "07:45"},
            2, new String[]{"07:45", "08:20"},
            3, new String[]{"08:20", "08:55"},
            4, new String[]{"08:55", "09:30"},
            5, new String[]{"09:30", "10:05"},
            6, new String[]{"10:40", "11:10"},
            7, new String[]{"11:10", "11:45"},
            8, new String[]{"11:45", "12:20"},
            9, new String[]{"12:20", "12:55"}
    );

    private final ExerciseTargetRepository exerciseTargetRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final SchoolPeriodRepository schoolPeriodRepository;
    private final TimetableDocumentParserService timetableDocumentParserService;
    private final AcademicYearRepository academicYearRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final AssessmentRepository assessmentRepository;
    private final AuditService auditService;

    // ------------------------------------------------------------------ Exercise Targets

    @Transactional(readOnly = true)
    public List<ExerciseTargetResponse> listTargets() {
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty()) {
            return List.of();
        }
        return exerciseTargetRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(
                        termOpt.get().getId())
                .stream()
                .map(this::toTargetResponse)
                .toList();
    }

    @Transactional
    public ExerciseTargetResponse upsertTarget(Long existingId, UpsertExerciseTargetRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));
        User actor = userRepository.findById(actorUserId).orElse(null);

        int weekly = request.weeklyTarget();
        int monthly = (request.monthlyTarget() != null && request.monthlyTarget() > 0)
                ? request.monthlyTarget()
                : weekly * 4;
        int termly = (request.termlyTarget() != null && request.termlyTarget() > 0)
                ? request.termlyTarget()
                : weekly * 12;

        ExerciseTarget target;
        if (existingId != null) {
            target = exerciseTargetRepository.findById(existingId)
                    .orElseThrow(() -> new ResourceNotFoundException("Exercise target not found: " + existingId));
        } else {
            target = exerciseTargetRepository
                    .findByTermIdAndSchoolClassIdAndSubjectId(term.getId(), schoolClass.getId(), subject.getId())
                    .orElseGet(() -> ExerciseTarget.builder()
                            .term(term)
                            .schoolClass(schoolClass)
                            .subject(subject)
                            .build());
        }

        target.setSchoolClass(schoolClass);
        target.setSubject(subject);
        target.setWeeklyTarget(weekly);
        target.setMonthlyTarget(monthly);
        target.setTermlyTarget(termly);
        target.setUpdatedBy(actor);

        ExerciseTarget saved = exerciseTargetRepository.save(target);
        auditService.log("SENIOR_MASTER_TARGET_SAVED", "exercise_targets", saved.getId().toString(),
                Map.of(
                        "class", schoolClass.getDisplayName(),
                        "subject", subject.getName(),
                        "weekly", weekly,
                        "monthly", monthly,
                        "termly", termly
                ));

        return toTargetResponse(saved);
    }

    // ------------------------------------------------------------------ Timetable Slots

    @Transactional(readOnly = true)
    public List<TimetableSlotResponse> listTimetable(Long classId) {
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty()) {
            return List.of();
        }
        List<TimetableSlot> slots = (classId != null)
                ? timetableSlotRepository.findByTermIdAndSchoolClassIdOrderByDayOfWeekAscPeriodNumberAsc(
                        termOpt.get().getId(), classId)
                : timetableSlotRepository
                        .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(
                                termOpt.get().getId());
        return slots.stream().map(this::toSlotResponse).toList();
    }

    @Transactional
    public TimetableSlotResponse upsertTimetableSlot(
            Long existingId, UpsertTimetableSlotRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));

        String normalizedDay = request.dayOfWeek().trim().toUpperCase(Locale.ROOT);
        if (!VALID_DAYS.contains(normalizedDay)) {
            throw new BadRequestException("Invalid dayOfWeek: " + request.dayOfWeek());
        }

        Subject secondarySubject = null;
        if (request.secondarySubjectId() != null && !request.secondarySubjectId().equals(subject.getId())) {
            secondarySubject = subjectRepository.findById(request.secondarySubjectId())
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Secondary subject not found: " + request.secondarySubjectId()));
        }

        User teacher = null;
        if (request.teacherId() != null) {
            teacher = userRepository.findById(request.teacherId())
                    .orElseThrow(() -> new ResourceNotFoundException("Teacher not found: " + request.teacherId()));
        }
        User actor = userRepository.findById(actorUserId).orElse(null);

        SchoolPeriod resolvedPeriod = resolveTeachablePeriod(request.periodId(), request.periodNumber(), term.getSchoolId());
        int effectivePeriodNumber = request.periodNumber();
        if (resolvedPeriod != null && request.periodId() != null) {
            effectivePeriodNumber = computeLessonNumber(resolvedPeriod, term.getSchoolId(), request.periodNumber());
        }

        Optional<TimetableSlot> existingClassSlot = timetableSlotRepository
                .findByTermIdAndSchoolClassIdAndDayOfWeekAndPeriodNumber(
                        term.getId(), schoolClass.getId(), normalizedDay, effectivePeriodNumber);

        TimetableSlot slot;
        if (existingId != null) {
            slot = timetableSlotRepository.findById(existingId)
                    .orElseThrow(() -> new ResourceNotFoundException("Timetable slot not found: " + existingId));
            if (existingClassSlot.isPresent() && !existingClassSlot.get().getId().equals(slot.getId())) {
                throw new ConflictException(
                        schoolClass.getDisplayName() + " already has "
                                + existingClassSlot.get().getSubject().getName()
                                + " scheduled on " + normalizedDay.substring(0, 3) + " P" + effectivePeriodNumber + ".");
            }
        } else {
            if (existingClassSlot.isPresent()) {
                throw new ConflictException(
                        schoolClass.getDisplayName() + " already has "
                                + existingClassSlot.get().getSubject().getName()
                                + " scheduled on " + normalizedDay.substring(0, 3) + " P" + effectivePeriodNumber + ".");
            }
            slot = TimetableSlot.builder()
                    .term(term)
                    .schoolClass(schoolClass)
                    .dayOfWeek(normalizedDay)
                    .periodNumber(effectivePeriodNumber)
                    .build();
        }

        if (teacher != null) {
            Optional<TimetableSlot> clash = timetableSlotRepository
                    .findByTermIdAndTeacherIdAndDayOfWeekAndPeriodNumber(
                            term.getId(), teacher.getId(), normalizedDay, effectivePeriodNumber);
            if (clash.isPresent() && (slot.getId() == null || !clash.get().getId().equals(slot.getId()))) {
                throw new ConflictException(
                        teacher.getFullName() + " is already assigned to "
                                + clash.get().getSchoolClass().getDisplayName()
                                + " on " + normalizedDay.substring(0, 3) + " P" + effectivePeriodNumber + ".");
            }
        }

        String[] times = resolvePeriodTimes(resolvedPeriod, effectivePeriodNumber);
        String computedCode = buildDisplayCode(subject, secondarySubject);

        slot.setSchoolClass(schoolClass);
        slot.setSubject(subject);
        slot.setSecondarySubject(secondarySubject);
        slot.setTeacher(teacher);
        slot.setDayOfWeek(normalizedDay);
        slot.setPeriod(resolvedPeriod);
        slot.setPeriodNumber(effectivePeriodNumber);
        slot.setDisplayCode(computedCode);
        slot.setStartTime(times[0]);
        slot.setEndTime(times[1]);
        slot.setRoom(request.room() != null && !request.room().isBlank() ? request.room().trim() : null);
        slot.setUpdatedBy(actor);

        TimetableSlot saved = timetableSlotRepository.save(slot);
        auditService.log("SENIOR_MASTER_TIMETABLE_SAVED", "timetable_slots", saved.getId().toString(),
                Map.of(
                        "class", schoolClass.getDisplayName(),
                        "subject", subject.getName(),
                        "day", normalizedDay,
                        "period", effectivePeriodNumber
                ));

        return toSlotResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TeacherOptionItem> listActiveTeachers() {
        return teacherProfileRepository.findByActiveTrueOrderByIdAsc().stream()
                .filter(tp -> tp.getUser() != null && tp.getUser().isActive())
                .map(tp -> new TeacherOptionItem(
                        tp.getUser().getId(),
                        tp.getUser().getFullName(),
                        tp.getDepartment() != null ? tp.getDepartment() : "Academics"
                ))
                .toList();
    }

    // ------------------------------------------------------------------ Live Actual vs Target Progress

    @Transactional(readOnly = true)
    public ExerciseProgressResponse getExerciseProgress(String periodRaw) {
        String period = normalizePeriod(periodRaw);
        List<SchoolClass> activeClasses = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty()) {
            return new ExerciseProgressResponse(
                    period, "No Active Term", "", 0, 0, activeClasses.size(), 0, List.of(), List.of()
            );
        }

        Term term = termOpt.get();
        List<ExerciseTarget> targets = exerciseTargetRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(term.getId());

        // Map (classId, subjectId) -> Teacher full name & userId from TimetableSlot or TeacherAllocation
        record ClassSubjectKey(Long classId, Long subjectId) {}
        Map<ClassSubjectKey, String> teacherByKey = new HashMap<>();
        Map<ClassSubjectKey, Long> teacherUserIdByKey = new HashMap<>();
        for (TimetableSlot slot : timetableSlotRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(
                        term.getId())) {
            if (slot.getTeacher() != null) {
                ClassSubjectKey k = new ClassSubjectKey(slot.getSchoolClass().getId(), slot.getSubject().getId());
                teacherByKey.putIfAbsent(k, slot.getTeacher().getFullName());
                teacherUserIdByKey.putIfAbsent(k, slot.getTeacher().getId());
            }
        }
        for (TeacherAllocation alloc : teacherAllocationRepository
                .findByAcademicYearId(term.getAcademicYear().getId())) {
            ClassSubjectKey k = new ClassSubjectKey(alloc.getSchoolClass().getId(), alloc.getSubject().getId());
            teacherByKey.putIfAbsent(k, alloc.getTeacher().getUser().getFullName());
            teacherUserIdByKey.putIfAbsent(k, alloc.getTeacher().getUser().getId());
        }

        // Count actual exercises logged by Subject Teachers (non-END_OF_TERM_PAPER assessments)
        OffsetDateTime cutoff = switch (period) {
            case "WEEKLY" -> OffsetDateTime.now().minusDays(7);
            case "MONTHLY" -> OffsetDateTime.now().minusDays(30);
            default -> null;
        };

        Map<ClassSubjectKey, Integer> actualByKey = new HashMap<>();
        for (Assessment a : assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId())) {
            if (a.getAssessmentType() == AssessmentType.END_OF_TERM_PAPER) {
                continue;
            }
            if (cutoff != null && a.getCreatedAt() != null && a.getCreatedAt().isBefore(cutoff)) {
                continue;
            }
            ClassSubjectKey key = new ClassSubjectKey(a.getSchoolClass().getId(), a.getSubject().getId());
            actualByKey.merge(key, 1, Integer::sum);
        }

        List<ExerciseProgressItem> items = new ArrayList<>();
        Map<Long, List<Integer>> pctsByClassId = new HashMap<>();
        long totalActual = 0;
        long totalTarget = 0;
        int behindCount = 0;

        for (ExerciseTarget t : targets) {
            ClassSubjectKey key = new ClassSubjectKey(t.getSchoolClass().getId(), t.getSubject().getId());
            int targetCount = switch (period) {
                case "WEEKLY" -> t.getWeeklyTarget();
                case "MONTHLY" -> t.getMonthlyTarget();
                default -> t.getTermlyTarget();
            };
            int actual = actualByKey.getOrDefault(key, 0);
            int pct = targetCount > 0 ? (int) Math.min(100L, Math.round((actual * 100.0) / targetCount)) : 0;
            boolean behind = pct < 70;
            if (behind) {
                behindCount++;
            }
            totalActual += Math.min(actual, targetCount);
            totalTarget += targetCount;

            pctsByClassId.computeIfAbsent(t.getSchoolClass().getId(), k -> new ArrayList<>()).add(pct);

            items.add(new ExerciseProgressItem(
                    t.getId(),
                    t.getSchoolClass().getId(),
                    t.getSchoolClass().getDisplayName(),
                    t.getSchoolClass().getFormLevel(),
                    t.getSubject().getId(),
                    t.getSubject().getName(),
                    teacherUserIdByKey.get(key),
                    teacherByKey.getOrDefault(key, "Subject Teacher"),
                    actual,
                    targetCount,
                    pct,
                    behind
            ));
        }

        int overallPct = totalTarget > 0
                ? (int) Math.min(100L, Math.round((totalActual * 100.0) / totalTarget))
                : 0;

        // Build Form 1..6 grouped bar chart data
        Map<Integer, List<ClassProgressBarItem>> byForm = new LinkedHashMap<>();
        for (SchoolClass cls : activeClasses) {
            List<Integer> clsPcts = pctsByClassId.get(cls.getId());
            int clsPct = (clsPcts != null && !clsPcts.isEmpty())
                    ? (int) Math.round(clsPcts.stream().mapToInt(Integer::intValue).average().orElse(0))
                    : 0;
            String shortLabel = cls.getFormLevel() + cls.getStreamName().trim();
            byForm.computeIfAbsent(cls.getFormLevel(), k -> new ArrayList<>())
                    .add(new ClassProgressBarItem(cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(), clsPct));
        }

        List<FormProgressGroup> formGroups = byForm.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(e -> new FormProgressGroup(e.getKey(), "Form " + e.getKey(), e.getValue()))
                .toList();

        return new ExerciseProgressResponse(
                period,
                term.getName(),
                term.getAcademicYear().getYearName(),
                overallPct,
                targets.size(),
                activeClasses.size(),
                behindCount,
                items,
                formGroups
        );
    }

    /**
     * Used by HeadService so HEAD's "Exercises %" card pulls live (actual / target) * 100
     * whenever Senior Master targets exist.
     */
    @Transactional(readOnly = true)
    public Optional<Integer> getRolledUpTermlyExerciseProgressPct() {
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty() || exerciseTargetRepository.countByTermId(termOpt.get().getId()) == 0) {
            return Optional.empty();
        }
        return Optional.of(getExerciseProgress("TERMLY").overallProgressPct());
    }

    /**
     * Used by HeadService so DEPUTY_HEAD sees real overdue-exercise alerts from Senior Master targets.
     */
    @Transactional(readOnly = true)
    public int getBehindTargetCount(String period) {
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty() || exerciseTargetRepository.countByTermId(termOpt.get().getId()) == 0) {
            return 0;
        }
        return getExerciseProgress(period).behindTargetCount();
    }

    // ------------------------------------------------------------------ Helpers

    private Optional<Term> resolveCurrentTerm() {
        return termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
    }

    private static String normalizePeriod(String raw) {
        if (raw == null || raw.isBlank()) {
            return "WEEKLY";
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "MONTHLY" -> "MONTHLY";
            case "TERMLY" -> "TERMLY";
            default -> "WEEKLY";
        };
    }

    private ExerciseTargetResponse toTargetResponse(ExerciseTarget t) {
        return new ExerciseTargetResponse(
                t.getId(),
                t.getTerm().getId(),
                t.getTerm().getName(),
                t.getSchoolClass().getId(),
                t.getSchoolClass().getDisplayName(),
                t.getSchoolClass().getFormLevel(),
                t.getSubject().getId(),
                t.getSubject().getName(),
                t.getWeeklyTarget(),
                t.getMonthlyTarget(),
                t.getTermlyTarget(),
                t.getUpdatedAt()
        );
    }

    private SchoolPeriod resolveTeachablePeriod(Long periodId, int periodNumber, Long schoolId) {
        if (periodId != null) {
            SchoolPeriod p = (schoolId != null
                    ? schoolPeriodRepository.findByIdAndSchoolId(periodId, schoolId)
                    : schoolPeriodRepository.findById(periodId))
                    .orElseThrow(() -> new ResourceNotFoundException("School period not found: " + periodId));
            if (!p.isTeachable()) {
                throw new BadRequestException(
                        "Cannot assign a lesson to a " + p.getPeriodType() + " period (" + p.getLabel() + ").");
            }
            return p;
        }
        if (schoolId == null) {
            return null;
        }
        List<SchoolPeriod> teachable = schoolPeriodRepository
                .findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId).stream()
                .filter(SchoolPeriod::isTeachable)
                .toList();
        if (periodNumber >= 1 && periodNumber <= teachable.size()) {
            return teachable.get(periodNumber - 1);
        }
        return null;
    }

    private int computeLessonNumber(SchoolPeriod target, Long schoolId, int fallback) {
        if (schoolId == null) {
            return fallback;
        }
        List<SchoolPeriod> teachable = schoolPeriodRepository
                .findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId).stream()
                .filter(SchoolPeriod::isTeachable)
                .toList();
        for (int i = 0; i < teachable.size(); i++) {
            if (teachable.get(i).getId().equals(target.getId())) {
                return i + 1;
            }
        }
        return fallback;
    }

    private static String[] resolvePeriodTimes(SchoolPeriod period, int periodNumber) {
        if (period != null) {
            return new String[]{
                    period.getStartTime().toString().substring(0, 5),
                    period.getEndTime().toString().substring(0, 5)
            };
        }
        return PERIOD_TIMES.getOrDefault(periodNumber, new String[]{"07:30", "08:10"});
    }

    private TimetableSlotResponse toSlotResponse(TimetableSlot s) {
        String[] defaultTimes = resolvePeriodTimes(s.getPeriod(), s.getPeriodNumber());
        String primaryCode = shortSubjectCode(s.getSubject());
        String displayCode = (s.getDisplayCode() != null && !s.getDisplayCode().isBlank())
                ? s.getDisplayCode()
                : buildDisplayCode(s.getSubject(), s.getSecondarySubject());
        String fullSubjectName = s.getSecondarySubject() != null
                ? s.getSubject().getName() + " / " + s.getSecondarySubject().getName()
                : s.getSubject().getName();
        String startTime = s.getPeriod() != null
                ? s.getPeriod().getStartTime().toString().substring(0, 5)
                : (s.getStartTime() != null ? s.getStartTime() : defaultTimes[0]);
        String endTime = s.getPeriod() != null
                ? s.getPeriod().getEndTime().toString().substring(0, 5)
                : (s.getEndTime() != null ? s.getEndTime() : defaultTimes[1]);
        return new TimetableSlotResponse(
                s.getId(),
                s.getTerm().getId(),
                s.getSchoolClass().getId(),
                s.getSchoolClass().getDisplayName(),
                s.getSchoolClass().getFormLevel(),
                s.getSubject().getId(),
                primaryCode,
                fullSubjectName,
                s.getSecondarySubject() != null ? s.getSecondarySubject().getId() : null,
                s.getSecondarySubject() != null ? s.getSecondarySubject().getName() : null,
                displayCode,
                s.getTeacher() != null ? s.getTeacher().getId() : null,
                s.getTeacher() != null ? s.getTeacher().getFullName() : "Unassigned",
                s.getDayOfWeek(),
                s.getPeriod() != null ? s.getPeriod().getId() : null,
                s.getPeriod() != null ? s.getPeriod().getLabel() : ("Period " + s.getPeriodNumber()),
                s.getPeriodNumber(),
                startTime,
                endTime,
                s.getRoom()
        );
    }

    private static String buildDisplayCode(Subject primary, Subject secondary) {
        String code = shortSubjectCode(primary);
        if (secondary != null) {
            return code + "/" + shortSubjectCode(secondary);
        }
        return code;
    }

    private static String shortSubjectCode(Subject subject) {
        if (subject == null) {
            return "";
        }
        String raw = subject.getCode();
        if (raw != null && !raw.isBlank()) {
            return raw.trim().toUpperCase(Locale.ROOT);
        }
        String name = subject.getName() != null ? subject.getName().trim().toUpperCase(Locale.ROOT) : "";
        return name.length() <= 5 ? name : name.substring(0, 5);
    }

    // ------------------------------------------------------------------ Timetable Upload & Publish

    @Transactional(readOnly = true)
    public TimetableUploadPreviewResponse previewTimetableUpload(MultipartFile file) {
        List<SchoolClass> classes = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        List<Subject> subjects = subjectRepository.findByActiveTrueOrderByNameAsc();
        List<User> teachers = userRepository.findAllByOrderByFullNameAsc().stream()
                .filter(User::isActive)
                .toList();
        return timetableDocumentParserService.parseDocument(file, classes, subjects, teachers);
    }

    @Transactional
    public PublishTimetableResponse publishUploadedTimetable(PublishTimetableRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        List<UpsertTimetableSlotRequest> entries = request.entries() != null ? request.entries() : List.of();
        if (entries.isEmpty()) {
            throw new BadRequestException("No timetable entries provided to publish.");
        }

        if (request.replaceExisting()) {
            timetableSlotRepository.deleteByTermId(term.getId());
            timetableSlotRepository.flush();
        }

        int published = 0;
        int skipped = 0;
        List<String> warnings = new ArrayList<>();

        for (UpsertTimetableSlotRequest entry : entries) {
            try {
                upsertTimetableSlot(null, entry, actorUserId);
                published++;
            } catch (RuntimeException ex) {
                skipped++;
                warnings.add("Skipped " + entry.dayOfWeek() + " P" + entry.periodNumber() + ": " + ex.getMessage());
            }
        }

        auditService.log("SENIOR_MASTER_TIMETABLE_PUBLISHED", "timetable_slots", term.getId().toString(),
                Map.of("published", published, "skipped", skipped, "replaceExisting", request.replaceExisting()));

        return new PublishTimetableResponse(published, skipped, warnings);
    }

    // ------------------------------------------------------------------ Unified Class & Teacher Management

    @Transactional(readOnly = true)
    public List<ManagedClassItem> listManagedClasses() {
        List<SchoolClass> classes = schoolClassRepository.findAllByOrderByFormLevelAscStreamNameAsc();
        Optional<AcademicYear> yearOpt = resolveCurrentAcademicYear();
        Optional<Term> termOpt = resolveCurrentTerm();

        Map<Long, List<ClassSubjectTeacherItem>> allocsByClassId = new HashMap<>();
        if (yearOpt.isPresent()) {
            for (TeacherAllocation a : teacherAllocationRepository.findByAcademicYearId(yearOpt.get().getId())) {
                Long cId = a.getSchoolClass().getId();
                allocsByClassId.computeIfAbsent(cId, k -> new ArrayList<>()).add(
                        new ClassSubjectTeacherItem(
                                a.getId(),
                                a.getSubject().getId(),
                                shortSubjectCode(a.getSubject()),
                                a.getSubject().getName(),
                                a.getTeacher().getUser().getId(),
                                a.getTeacher().getId(),
                                a.getTeacher().getUser().getFullName()
                        )
                );
            }
        }

        Map<Long, Integer> targetCountsByClassId = new HashMap<>();
        if (termOpt.isPresent()) {
            for (ExerciseTarget t : exerciseTargetRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(termOpt.get().getId())) {
                targetCountsByClassId.merge(t.getSchoolClass().getId(), 1, Integer::sum);
            }
        }

        return classes.stream().map(c -> new ManagedClassItem(
                c.getId(),
                c.getFormLevel(),
                c.getStreamName(),
                c.getDisplayName(),
                c.getCapacity(),
                c.isActive(),
                c.getClassTeacher() != null ? c.getClassTeacher().getId() : null,
                c.getClassTeacher() != null ? c.getClassTeacher().getFullName() : null,
                allocsByClassId.getOrDefault(c.getId(), List.of()),
                targetCountsByClassId.getOrDefault(c.getId(), 0)
        )).toList();
    }

    @Transactional
    public ManagedClassItem upsertClass(Long existingId, UpsertClassRequest request, Long actorUserId) {
        String stream = request.streamName().trim();
        String displayName = (request.displayName() != null && !request.displayName().isBlank())
                ? request.displayName().trim()
                : formatDefaultClassName(request.formLevel(), stream);
        int capacity = (request.capacity() != null && request.capacity() > 0) ? request.capacity() : 40;

        User classTeacher = null;
        if (request.classTeacherId() != null) {
            classTeacher = userRepository.findById(request.classTeacherId())
                    .orElseThrow(() -> new ResourceNotFoundException("Class teacher not found: " + request.classTeacherId()));
        }

        SchoolClass schoolClass;
        if (existingId != null) {
            schoolClass = schoolClassRepository.findById(existingId)
                    .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + existingId));
            if (!schoolClass.getDisplayName().equalsIgnoreCase(displayName)
                    && schoolClassRepository.existsByDisplayNameIgnoreCase(displayName)) {
                throw new ConflictException("Class '" + displayName + "' already exists.");
            }
        } else {
            if (schoolClassRepository.existsByDisplayNameIgnoreCase(displayName)) {
                throw new ConflictException("Class '" + displayName + "' already exists.");
            }
            schoolClass = SchoolClass.builder().active(true).build();
        }

        schoolClass.setFormLevel(request.formLevel());
        schoolClass.setStreamName(stream);
        schoolClass.setDisplayName(displayName);
        schoolClass.setCapacity(capacity);
        schoolClass.setClassTeacher(classTeacher);
        if (request.active() != null) {
            schoolClass.setActive(request.active());
        }

        SchoolClass saved = schoolClassRepository.save(schoolClass);
        auditService.log(existingId != null ? "SENIOR_MASTER_CLASS_UPDATED" : "SENIOR_MASTER_CLASS_CREATED",
                "classes", saved.getId().toString(),
                Map.of("displayName", saved.getDisplayName(), "actorUserId", actorUserId != null ? actorUserId : 0L));

        return listManagedClasses().stream()
                .filter(item -> item.id().equals(saved.getId()))
                .findFirst()
                .orElseThrow();
    }

    @Transactional
    public ClassSubjectTeacherItem assignSubjectTeacher(
            Long classId, AssignSubjectTeacherRequest request, Long actorUserId) {
        SchoolClass schoolClass = schoolClassRepository.findById(classId)
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + classId));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));
        User teacherUser = userRepository.findById(request.teacherUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Teacher not found: " + request.teacherUserId()));
        AcademicYear year = resolveCurrentAcademicYear()
                .orElseThrow(() -> new BadRequestException("No active academic year configured"));

        TeacherProfile profile = teacherProfileRepository.findByUserId(teacherUser.getId())
                .orElseGet(() -> teacherProfileRepository.save(TeacherProfile.builder()
                        .user(teacherUser)
                        .employeeNumber("FHS-T-" + teacherUser.getId())
                        .department(subject.getDepartment() != null ? subject.getDepartment() : "Academics")
                        .employmentType("PERMANENT")
                        .status("ACTIVE")
                        .active(true)
                        .build()));

        // Swap out any previous teacher assigned to this exact (class, subject, year)
        List<TeacherAllocation> existing = teacherAllocationRepository
                .findBySchoolClassIdAndSubjectIdAndAcademicYearId(schoolClass.getId(), subject.getId(), year.getId());
        for (TeacherAllocation old : existing) {
            if (old.getTeacher().getId().equals(profile.getId())) {
                return new ClassSubjectTeacherItem(
                        old.getId(), subject.getId(), shortSubjectCode(subject), subject.getName(),
                        teacherUser.getId(), profile.getId(), teacherUser.getFullName()
                );
            }
        }
        if (!existing.isEmpty()) {
            teacherAllocationRepository.deleteAll(existing);
            teacherAllocationRepository.flush();
        }

        TeacherAllocation saved = teacherAllocationRepository.save(TeacherAllocation.builder()
                .teacher(profile)
                .schoolClass(schoolClass)
                .subject(subject)
                .academicYear(year)
                .build());

        auditService.log("SENIOR_MASTER_SUBJECT_TEACHER_ASSIGNED", "teacher_allocations", saved.getId().toString(),
                Map.of("class", schoolClass.getDisplayName(), "subject", subject.getName(), "teacher", teacherUser.getFullName()));

        return new ClassSubjectTeacherItem(
                saved.getId(),
                subject.getId(),
                shortSubjectCode(subject),
                subject.getName(),
                teacherUser.getId(),
                profile.getId(),
                teacherUser.getFullName()
        );
    }

    @Transactional
    public void removeSubjectTeacher(Long classId, Long allocationId, Long actorUserId) {
        TeacherAllocation alloc = teacherAllocationRepository.findById(allocationId)
                .orElseThrow(() -> new ResourceNotFoundException("Subject teacher assignment not found: " + allocationId));
        if (!alloc.getSchoolClass().getId().equals(classId)) {
            throw new BadRequestException("Assignment does not belong to class " + classId);
        }
        teacherAllocationRepository.delete(alloc);
        auditService.log("SENIOR_MASTER_SUBJECT_TEACHER_REMOVED", "teacher_allocations", allocationId.toString(),
                Map.of("classId", classId, "actorUserId", actorUserId != null ? actorUserId : 0L));
    }

    private Optional<AcademicYear> resolveCurrentAcademicYear() {
        Optional<Term> term = resolveCurrentTerm();
        if (term.isPresent() && term.get().getAcademicYear() != null) {
            return Optional.of(term.get().getAcademicYear());
        }
        return academicYearRepository.findByCurrentTrue()
                .or(() -> academicYearRepository.findAll().stream().findFirst());
    }

    private static String formatDefaultClassName(int formLevel, String stream) {
        if (formLevel == 5) return "Lower 6 " + stream;
        if (formLevel == 6) return "Upper 6 " + stream;
        return stream.length() == 1 ? "Form " + formLevel + stream.toUpperCase(Locale.ROOT) : "Form " + formLevel + " " + stream;
    }
}
