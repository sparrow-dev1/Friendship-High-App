package com.friendshiphigh.teacher;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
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
import com.friendshiphigh.attendance.AttendanceRecord;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
import com.friendshiphigh.attendance.StaffAttendanceCheckin;
import com.friendshiphigh.attendance.StaffAttendanceCheckinRepository;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.head.StaffReminder;
import com.friendshiphigh.head.StaffReminderRepository;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.AssessmentStatus;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.seniormaster.ExerciseTarget;
import com.friendshiphigh.seniormaster.ExerciseTargetRepository;
import com.friendshiphigh.seniormaster.TimetableSlot;
import com.friendshiphigh.seniormaster.TimetableSlotRepository;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.AssignHodRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.AssignHodResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.AssignedSubjectItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.ClassStudentRow;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.CreateDepartmentReportRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.CreateDepartmentRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.DepartmentItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.DepartmentReportResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HodAssessmentReviewItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HodDepartmentOverviewResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HodTeacherProgressItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.HomeroomClassItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.LogExerciseRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.LogExerciseResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.NextDueItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.RecordMarksRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.RecordMarksResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.RegisterEntryItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.SaveRegisterRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.SaveRegisterResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.StudentExerciseCommentItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.StudentMarkEntryItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherCheckInRequest;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherCheckInResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherClassSummary;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherLessonItem;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherMyClassesResponse;
import com.friendshiphigh.teacher.dto.TeacherHodDtos.TeacherTodayResponse;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.RoleRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class TeacherHodService {

    private static final ZoneId HARARE_ZONE = ZoneId.of("Africa/Harare");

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

    private final DepartmentRepository departmentRepository;
    private final DepartmentReportRepository departmentReportRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final ExerciseTargetRepository exerciseTargetRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final StaffAttendanceCheckinRepository staffAttendanceCheckinRepository;
    private final SchoolRepository schoolRepository;
    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final StaffReminderRepository staffReminderRepository;
    private final AuditService auditService;

    // ------------------------------------------------------------------ Teacher Geofenced GPS Attendance Check-In

    @Transactional(readOnly = true)
    public TeacherCheckInResponse getTodayCheckInStatus(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        School school = user.getSchoolId() != null
                ? schoolRepository.findById(user.getSchoolId()).orElse(null)
                : null;

        int radius = (school != null && school.getGeofenceRadiusMeters() != null && school.getGeofenceRadiusMeters() > 0)
                ? school.getGeofenceRadiusMeters()
                : School.DEFAULT_GEOFENCE_RADIUS_METERS;
        boolean configured = school != null && school.getLatitude() != null && school.getLongitude() != null;

        LocalDate today = LocalDate.now(HARARE_ZONE);
        Optional<StaffAttendanceCheckin> existing = staffAttendanceCheckinRepository
                .findByUserIdAndCheckinDate(userId, today);

        if (existing.isPresent()) {
            StaffAttendanceCheckin c = existing.get();
            return new TeacherCheckInResponse(
                    true,
                    c.getCheckinDate(),
                    c.getCheckedInAt(),
                    c.getDistanceMeters(),
                    radius,
                    configured,
                    school != null ? school.getLatitude() : null,
                    school != null ? school.getLongitude() : null,
                    configured ? null : "School GPS coordinates are not set yet by the System Administrator.",
                    "Checked in for today."
            );
        }

        return new TeacherCheckInResponse(
                false,
                today,
                null,
                null,
                radius,
                configured,
                school != null ? school.getLatitude() : null,
                school != null ? school.getLongitude() : null,
                configured ? null : "School GPS coordinates are not set yet by the System Administrator.",
                "Not checked in yet today."
        );
    }

    @Transactional
    public TeacherCheckInResponse checkInWithGps(Long userId, TeacherCheckInRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        if (user.getSchoolId() == null) {
            throw new BadRequestException("Only school staff members can record campus attendance check-ins.");
        }

        School school = schoolRepository.findById(user.getSchoolId())
                .orElseThrow(() -> new ResourceNotFoundException("School not found: " + user.getSchoolId()));

        int radius = (school.getGeofenceRadiusMeters() != null && school.getGeofenceRadiusMeters() > 0)
                ? school.getGeofenceRadiusMeters()
                : School.DEFAULT_GEOFENCE_RADIUS_METERS;

        boolean configured = school.getLatitude() != null && school.getLongitude() != null;
        Integer distanceMeters = null;
        String warning = null;

        if (configured) {
            int computed = haversineDistanceMeters(
                    request.latitude(),
                    request.longitude(),
                    school.getLatitude(),
                    school.getLongitude()
            );
            distanceMeters = computed;
            if (computed > radius) {
                throw new BadRequestException(
                        "You are outside your school's attendance zone (" + computed + "m away; max " + radius + "m)."
                );
            }
        } else {
            warning = "School GPS coordinates have not been configured yet; check-in recorded without geofence restriction.";
        }

        LocalDate today = LocalDate.now(HARARE_ZONE);
        StaffAttendanceCheckin checkin = staffAttendanceCheckinRepository
                .findByUserIdAndCheckinDate(userId, today)
                .orElseGet(() -> StaffAttendanceCheckin.builder()
                        .schoolId(school.getId())
                        .user(user)
                        .checkinDate(today)
                        .build());

        checkin.setLatitude(request.latitude());
        checkin.setLongitude(request.longitude());
        checkin.setDistanceMeters(distanceMeters);
        checkin.setMethod(configured ? "GPS_GEOFENCE" : "GPS_UNCONFIGURED");
        checkin.setStatus("PRESENT");
        checkin.setAutoMarked(false);
        checkin.setCheckedInAt(OffsetDateTime.now(HARARE_ZONE));

        StaffAttendanceCheckin saved = staffAttendanceCheckinRepository.save(checkin);

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("checkinDate", today.toString());
        audit.put("latitude", request.latitude());
        audit.put("longitude", request.longitude());
        if (distanceMeters != null) audit.put("distanceMeters", distanceMeters);
        audit.put("geofenceRadiusMeters", radius);
        audit.put("geofenceConfigured", configured);
        auditService.log("STAFF_GPS_CHECKIN", "staff_attendance_checkins", saved.getId().toString(), audit);

        String msg = configured
                ? "Attendance check-in verified (" + distanceMeters + "m from school; within " + radius + "m zone)."
                : "Attendance check-in recorded (school GPS geofence not yet configured).";

        return new TeacherCheckInResponse(
                true,
                saved.getCheckinDate(),
                saved.getCheckedInAt(),
                saved.getDistanceMeters(),
                radius,
                configured,
                school.getLatitude(),
                school.getLongitude(),
                warning,
                msg
        );
    }

    public static int haversineDistanceMeters(double lat1, double lon1, double lat2, double lon2) {
        final double earthRadiusMeters = 6_371_000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0)
                + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2.0)
                * Math.sin(dLon / 2.0);
        double c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
        return (int) Math.round(earthRadiusMeters * c);
    }

    // ------------------------------------------------------------------ Leadership: Departments & H.O.D. Assignment

    @Transactional(readOnly = true)
    public List<DepartmentItem> listDepartments() {
        List<TeacherProfile> profiles = teacherProfileRepository.findAllByOrderByIdAsc();
        return departmentRepository.findByActiveTrueOrderByNameAsc().stream()
                .map(d -> {
                    TeacherProfile hodProfile = profiles.stream()
                            .filter(tp -> tp.isHod() && tp.getUser() != null && (
                                    Objects.equals(tp.getDepartmentId(), d.getId())
                                            || (tp.getDepartment() != null && tp.getDepartment().equalsIgnoreCase(d.getName()))
                            ))
                            .findFirst()
                            .orElse(null);
                    return new DepartmentItem(
                            d.getId(),
                            d.getCode(),
                            d.getName(),
                            hodProfile != null ? hodProfile.getUser().getId() : null,
                            hodProfile != null ? hodProfile.getUser().getFullName() : null
                    );
                })
                .toList();
    }

    @Transactional
    public DepartmentItem createDepartment(CreateDepartmentRequest request, Long actorUserId) {
        String name = request.name().trim();
        if (departmentRepository.findByNameIgnoreCase(name).isPresent()) {
            throw new ConflictException("Department '" + name + "' already exists.");
        }
        String code = (request.code() != null && !request.code().isBlank())
                ? request.code().trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_]", "")
                : name.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("(^_|_$)", "");
        if (code.isBlank()) {
            code = "DEPT";
        }
        if (code.length() > 28) {
            code = code.substring(0, 28);
        }
        String baseCode = code;
        int suffix = 1;
        while (departmentRepository.findByCodeIgnoreCase(code).isPresent()) {
            code = baseCode + (++suffix);
        }

        Department saved = departmentRepository.save(Department.builder()
                .code(code)
                .name(name)
                .active(true)
                .build());

        Long hodUserId = null;
        String hodName = null;
        if (request.hodUserId() != null) {
            AssignHodResponse assigned = assignHod(
                    request.hodUserId(),
                    new AssignHodRequest(saved.getId(), true),
                    actorUserId
            );
            hodUserId = assigned.staffUserId();
            hodName = assigned.fullName();
        }

        auditService.log("LEADERSHIP_DEPARTMENT_CREATED", "departments", saved.getId().toString(),
                Map.of("name", saved.getName(), "code", saved.getCode()));

        return new DepartmentItem(saved.getId(), saved.getCode(), saved.getName(), hodUserId, hodName);
    }

    @Transactional
    public AssignHodResponse assignHod(Long staffUserId, AssignHodRequest request, Long actorUserId) {
        User staffUser = userRepository.findWithRolesById(staffUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff user not found: " + staffUserId));
        Department dept = departmentRepository.findById(request.departmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + request.departmentId()));

        TeacherProfile profile = teacherProfileRepository.findByUserId(staffUserId)
                .orElseGet(() -> TeacherProfile.builder()
                        .user(staffUser)
                        .active(true)
                        .employmentType("PERMANENT")
                        .status("ACTIVE")
                        .build());

        boolean isHod = Boolean.TRUE.equals(request.isHod());
        profile.setDepartmentId(dept.getId());
        profile.setDepartment(dept.getName());
        profile.setHod(isHod);
        teacherProfileRepository.save(profile);

        // Sync HOD role on User while preserving TEACHER role
        roleRepository.findByName("HOD").ifPresent(hodRole -> {
            if (isHod) {
                staffUser.getRoles().add(hodRole);
            } else {
                staffUser.getRoles().removeIf(r -> "HOD".equalsIgnoreCase(r.getName()));
            }
            userRepository.save(staffUser);
        });

        auditService.log("LEADERSHIP_HOD_ASSIGNED", "teacher_profiles", staffUserId.toString(),
                Map.of(
                        "staff", staffUser.getFullName(),
                        "department", dept.getName(),
                        "isHod", isHod,
                        "actorUserId", actorUserId != null ? actorUserId : 0L
                ));

        return new AssignHodResponse(
                staffUser.getId(),
                staffUser.getFullName(),
                dept.getId(),
                dept.getName(),
                isHod
        );
    }

    // ------------------------------------------------------------------ Teacher: Today Schedule & Dashboard

    @Transactional(readOnly = true)
    public TeacherTodayResponse getTodaySchedule(Long teacherUserId) {
        User teacher = userRepository.findWithRolesById(teacherUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Teacher not found: " + teacherUserId));
        TeacherProfile profile = teacherProfileRepository.findByUserId(teacherUserId).orElse(null);

        boolean hasHodRole = teacher.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> "HOD".equalsIgnoreCase(r));
        boolean isHod = (profile != null && profile.isHod()) || hasHodRole;

        Department dept = resolveTeacherDepartment(profile);
        Long departmentId = dept != null ? dept.getId() : null;
        String departmentName = dept != null
                ? dept.getName()
                : (profile != null && profile.getDepartment() != null ? profile.getDepartment() : null);

        LocalDate today = LocalDate.now(HARARE_ZONE);
        LocalTime nowTime = LocalTime.now(HARARE_ZONE);
        DayOfWeek dow = today.getDayOfWeek();
        boolean isWeekend = (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY);
        String targetDay = isWeekend ? "MONDAY" : dow.name();

        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty()) {
            return new TeacherTodayResponse(
                    teacherUserId, teacher.getFullName(), isHod, departmentId, departmentName,
                    targetDay, isWeekend, null, null, null, null,
                    List.of(), List.of(), 0, 0, 0, 0, List.of(), List.of()
            );
        }

        Term term = termOpt.get();
        List<TimetableSlot> mySlots = timetableSlotRepository
                .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(term.getId(), teacherUserId);
        List<TeacherAllocation> myAllocations = profile != null
                ? teacherAllocationRepository.findByTeacherIdAndAcademicYearId(
                        profile.getId(), term.getAcademicYear().getId())
                : List.of();

        // Determine which classes have attendance marked today
        Set<Long> myClassIds = new HashSet<>();
        for (TimetableSlot s : mySlots) {
            myClassIds.add(s.getSchoolClass().getId());
        }
        for (TeacherAllocation a : myAllocations) {
            myClassIds.add(a.getSchoolClass().getId());
        }

        Map<Long, Integer> studentCountByClass = new HashMap<>();
        for (Object[] row : enrollmentRepository.countBySchoolClassForTerm(term.getId())) {
            studentCountByClass.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
        }
        Set<Long> allMarkedToday = new HashSet<>(
                attendanceRecordRepository.findDistinctClassIdsMarkedOnDate(term.getId(), today));
        Set<Long> markedClassIdsToday = new HashSet<>();
        for (Long cid : myClassIds) {
            if (allMarkedToday.contains(cid)) {
                markedClassIdsToday.add(cid);
            }
        }

        List<TeacherLessonItem> weeklyLessonItems = mySlots.stream()
                .map(s -> toLessonItem(s, markedClassIdsToday.contains(s.getSchoolClass().getId())))
                .toList();

        List<TeacherLessonItem> todayLessons = weeklyLessonItems.stream()
                .filter(item -> targetDay.equalsIgnoreCase(item.dayOfWeek()))
                .sorted(Comparator.comparingInt(TeacherLessonItem::periodNumber))
                .toList();

        // Compute currentLesson, nextLesson, minutesUntilNext
        TeacherLessonItem currentLesson = null;
        TeacherLessonItem nextLesson = null;
        Integer minutesUntilNext = null;
        Integer currentPeriodNumber = null;

        if (!isWeekend) {
            for (TeacherLessonItem lesson : todayLessons) {
                LocalTime start = LocalTime.parse(lesson.startTime());
                LocalTime end = LocalTime.parse(lesson.endTime());
                if (!nowTime.isBefore(start) && nowTime.isBefore(end)) {
                    currentLesson = lesson;
                    currentPeriodNumber = lesson.periodNumber();
                } else if (nowTime.isBefore(start) && nextLesson == null) {
                    nextLesson = lesson;
                    minutesUntilNext = (int) Math.max(1, Duration.between(nowTime, start).toMinutes());
                }
            }
        } else if (!todayLessons.isEmpty()) {
            nextLesson = todayLessons.get(0);
        }

        // Compute weekly exercises logged vs Senior Master targets for this teacher's (class, subject) pairs
        record ClassSubjectKey(Long classId, Long subjectId) {}
        record AssignedPair(SchoolClass schoolClass, Subject subject) {}
        Map<ClassSubjectKey, AssignedPair> uniqueClassSubjects = new LinkedHashMap<>();
        for (TimetableSlot s : mySlots) {
            uniqueClassSubjects.putIfAbsent(
                    new ClassSubjectKey(s.getSchoolClass().getId(), s.getSubject().getId()),
                    new AssignedPair(s.getSchoolClass(), s.getSubject()));
        }
        for (TeacherAllocation a : myAllocations) {
            uniqueClassSubjects.putIfAbsent(
                    new ClassSubjectKey(a.getSchoolClass().getId(), a.getSubject().getId()),
                    new AssignedPair(a.getSchoolClass(), a.getSubject()));
        }

        Map<ClassSubjectKey, Integer> weeklyTargetByKey = new HashMap<>();
        for (ExerciseTarget et : exerciseTargetRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(term.getId())) {
            weeklyTargetByKey.put(
                    new ClassSubjectKey(et.getSchoolClass().getId(), et.getSubject().getId()),
                    et.getWeeklyTarget());
        }

        OffsetDateTime weekCutoff = OffsetDateTime.now().minusDays(7);
        Map<ClassSubjectKey, Integer> weeklyActualByKey = new HashMap<>();
        for (Assessment a : assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId())) {
            if (a.getAssessmentType() == AssessmentType.END_OF_TERM_PAPER) {
                continue;
            }
            if (a.getCreatedAt() != null && a.getCreatedAt().isBefore(weekCutoff)) {
                continue;
            }
            ClassSubjectKey key = new ClassSubjectKey(a.getSchoolClass().getId(), a.getSubject().getId());
            if (uniqueClassSubjects.containsKey(key)) {
                weeklyActualByKey.merge(key, 1, Integer::sum);
            }
        }

        int totalExercisesLogged = 0;
        int totalExercisesTarget = 0;
        List<TeacherClassSummary> assignedClasses = new ArrayList<>();
        List<NextDueItem> nextDue = new ArrayList<>();

        List<StaffReminder> reminders = staffReminderRepository.findByRecipientIdOrderByCreatedAtDesc(teacherUserId);
        for (int i = 0; i < Math.min(3, reminders.size()); i++) {
            StaffReminder rem = reminders.get(i);
            String senderLabel = rem.getSender() != null ? rem.getSender().getFullName() : "School Leadership";
            nextDue.add(new NextDueItem(
                    "REMINDER",
                    rem.getSubject(),
                    senderLabel + ": " + rem.getMessage(),
                    null,
                    null
            ));
        }

        Set<Long> addedRegisterDue = new HashSet<>();
        for (Map.Entry<ClassSubjectKey, AssignedPair> entry : uniqueClassSubjects.entrySet()) {
            ClassSubjectKey key = entry.getKey();
            AssignedPair sample = entry.getValue();
            int actual = weeklyActualByKey.getOrDefault(key, 0);
            int target = weeklyTargetByKey.getOrDefault(key, 3);
            totalExercisesLogged += actual;
            totalExercisesTarget += target;

            boolean regMarked = markedClassIdsToday.contains(key.classId());
            assignedClasses.add(new TeacherClassSummary(
                    sample.schoolClass().getId(),
                    sample.schoolClass().getDisplayName(),
                    sample.schoolClass().getFormLevel(),
                    sample.subject().getId(),
                    shortCode(sample.subject()),
                    sample.subject().getName(),
                    studentCountByClass.getOrDefault(key.classId(), 0),
                    regMarked,
                    actual,
                    target
            ));

            if (!regMarked && addedRegisterDue.add(key.classId())) {
                nextDue.add(new NextDueItem(
                        "REGISTER",
                        sample.schoolClass().getDisplayName() + " Register",
                        "Daily attendance not yet submitted",
                        key.classId(),
                        key.subjectId()
                ));
            }
            if (actual < target) {
                nextDue.add(new NextDueItem(
                        "EXERCISE",
                        sample.schoolClass().getDisplayName() + " " + shortCode(sample.subject()),
                        actual + " of " + target + " weekly exercises logged",
                        key.classId(),
                        key.subjectId()
                ));
            }
        }

        return new TeacherTodayResponse(
                teacherUserId,
                teacher.getFullName(),
                isHod,
                departmentId,
                departmentName,
                targetDay,
                isWeekend,
                currentPeriodNumber,
                currentLesson,
                nextLesson,
                minutesUntilNext,
                todayLessons,
                weeklyLessonItems,
                markedClassIdsToday.size(),
                myClassIds.size(),
                totalExercisesLogged,
                totalExercisesTarget,
                assignedClasses,
                nextDue.stream().limit(6).toList()
        );
    }

    @Transactional(readOnly = true)
    public TeacherMyClassesResponse getMyClasses(Long teacherUserId) {
        Optional<Term> termOpt = resolveCurrentTerm();
        LocalDate today = LocalDate.now(HARARE_ZONE);

        List<SchoolClass> activeClasses = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        List<SchoolClass> homeroomEntities = activeClasses.stream()
                .filter(c -> c.getClassTeacher() != null && c.getClassTeacher().getId().equals(teacherUserId))
                .toList();

        if (termOpt.isEmpty()) {
            List<HomeroomClassItem> homerooms = homeroomEntities.stream()
                    .map(c -> new HomeroomClassItem(c.getId(), c.getDisplayName(), c.getFormLevel(), 0, false))
                    .toList();
            return new TeacherMyClassesResponse(homerooms, List.of());
        }

        Term term = termOpt.get();
        Map<Long, Integer> studentCountByClass = new HashMap<>();
        for (Object[] row : enrollmentRepository.countBySchoolClassForTerm(term.getId())) {
            studentCountByClass.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
        }
        Set<Long> markedTodayIds = new HashSet<>(
                attendanceRecordRepository.findDistinctClassIdsMarkedOnDate(term.getId(), today));

        List<HomeroomClassItem> homeroomClasses = homeroomEntities.stream()
                .map(c -> new HomeroomClassItem(
                        c.getId(),
                        c.getDisplayName(),
                        c.getFormLevel(),
                        studentCountByClass.getOrDefault(c.getId(), 0),
                        markedTodayIds.contains(c.getId())))
                .toList();

        // Strictly collect ONLY subjects explicitly assigned to teacherUserId
        TeacherProfile profile = teacherProfileRepository.findByUserId(teacherUserId).orElse(null);
        List<TimetableSlot> mySlots = timetableSlotRepository
                .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(term.getId(), teacherUserId);
        List<TeacherAllocation> myAllocations = profile != null
                ? teacherAllocationRepository.findByTeacherIdAndAcademicYearId(
                        profile.getId(), term.getAcademicYear().getId())
                : List.of();

        record ClassSubjectKey(Long classId, Long subjectId) {}
        record AssignedPair(SchoolClass schoolClass, Subject subject) {}
        Map<ClassSubjectKey, AssignedPair> assignedPairs = new LinkedHashMap<>();

        for (TeacherAllocation alloc : myAllocations) {
            assignedPairs.putIfAbsent(
                    new ClassSubjectKey(alloc.getSchoolClass().getId(), alloc.getSubject().getId()),
                    new AssignedPair(alloc.getSchoolClass(), alloc.getSubject()));
        }
        for (TimetableSlot slot : mySlots) {
            assignedPairs.putIfAbsent(
                    new ClassSubjectKey(slot.getSchoolClass().getId(), slot.getSubject().getId()),
                    new AssignedPair(slot.getSchoolClass(), slot.getSubject()));
            if (slot.getSecondarySubject() != null) {
                assignedPairs.putIfAbsent(
                        new ClassSubjectKey(slot.getSchoolClass().getId(), slot.getSecondarySubject().getId()),
                        new AssignedPair(slot.getSchoolClass(), slot.getSecondarySubject()));
            }
        }

        Map<ClassSubjectKey, Integer> weeklyTargetByKey = new HashMap<>();
        for (ExerciseTarget et : exerciseTargetRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(term.getId())) {
            weeklyTargetByKey.put(
                    new ClassSubjectKey(et.getSchoolClass().getId(), et.getSubject().getId()),
                    et.getWeeklyTarget());
        }

        OffsetDateTime weekCutoff = OffsetDateTime.now().minusDays(7);
        Map<ClassSubjectKey, Integer> weeklyActualByKey = new HashMap<>();
        for (Assessment a : assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId())) {
            if (a.getAssessmentType() == AssessmentType.END_OF_TERM_PAPER) {
                continue;
            }
            if (a.getCreatedAt() != null && a.getCreatedAt().isBefore(weekCutoff)) {
                continue;
            }
            ClassSubjectKey key = new ClassSubjectKey(a.getSchoolClass().getId(), a.getSubject().getId());
            if (assignedPairs.containsKey(key)) {
                weeklyActualByKey.merge(key, 1, Integer::sum);
            }
        }

        List<AssignedSubjectItem> assignedSubjects = new ArrayList<>();
        for (Map.Entry<ClassSubjectKey, AssignedPair> entry : assignedPairs.entrySet()) {
            ClassSubjectKey key = entry.getKey();
            AssignedPair pair = entry.getValue();
            assignedSubjects.add(new AssignedSubjectItem(
                    key.classId(),
                    pair.schoolClass().getDisplayName(),
                    pair.schoolClass().getFormLevel(),
                    key.subjectId(),
                    shortCode(pair.subject()),
                    pair.subject().getName(),
                    studentCountByClass.getOrDefault(key.classId(), 0),
                    weeklyActualByKey.getOrDefault(key, 0),
                    weeklyTargetByKey.getOrDefault(key, 3)
            ));
        }

        return new TeacherMyClassesResponse(homeroomClasses, assignedSubjects);
    }

    @Transactional(readOnly = true)
    public List<ClassStudentRow> listClassStudents(Long classId, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireTeacherAssignedToClass(actorUserId, term.getId(), classId);
        LocalDate today = LocalDate.now(HARARE_ZONE);
        List<Enrollment> enrollments = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(term.getId(), classId);

        Map<Long, String> todayStatusByEnrollment = new HashMap<>();
        for (AttendanceRecord rec : attendanceRecordRepository
                .findByEnrollmentTermIdAndEnrollmentSchoolClassIdAndAttendanceDateOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(
                        term.getId(), classId, today)) {
            todayStatusByEnrollment.put(rec.getEnrollment().getId(), rec.getStatus().name());
        }

        return enrollments.stream()
                .filter(e -> e.getStudent() != null && "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                .map(e -> new ClassStudentRow(
                        e.getId(),
                        e.getStudent().getId(),
                        e.getStudent().getAdmissionNumber(),
                        e.getStudent().getFirstName() + " " + e.getStudent().getLastName(),
                        todayStatusByEnrollment.getOrDefault(e.getId(), null)
                ))
                .toList();
    }

    // ------------------------------------------------------------------ Teacher: Save Register

    @Transactional
    public SaveRegisterResponse saveRegister(SaveRegisterRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireTeacherAssignedToClass(actorUserId, term.getId(), request.classId());
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));
        LocalDate date = request.attendanceDate() != null ? request.attendanceDate() : LocalDate.now(HARARE_ZONE);

        List<Long> enrollmentIds = request.entries().stream().map(RegisterEntryItem::enrollmentId).toList();
        Map<Long, AttendanceRecord> existingByEnrollment = new HashMap<>();
        for (AttendanceRecord rec : attendanceRecordRepository
                .findByEnrollmentIdInAndAttendanceDate(enrollmentIds, date)) {
            existingByEnrollment.put(rec.getEnrollment().getId(), rec);
        }

        int presentCount = 0;
        int absentCount = 0;
        List<AttendanceRecord> toSave = new ArrayList<>();

        for (RegisterEntryItem item : request.entries()) {
            AttendanceStatus status = parseAttendanceStatus(item.status());
            if (status == AttendanceStatus.PRESENT || status == AttendanceStatus.LATE) {
                presentCount++;
            } else {
                absentCount++;
            }

            AttendanceRecord record = existingByEnrollment.get(item.enrollmentId());
            if (record == null) {
                Enrollment enrollment = enrollmentRepository.findById(item.enrollmentId())
                        .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + item.enrollmentId()));
                record = AttendanceRecord.builder()
                        .enrollment(enrollment)
                        .attendanceDate(date)
                        .build();
            }
            record.setStatus(status);
            record.setRemarks(item.remarks() != null && !item.remarks().isBlank() ? item.remarks().trim() : null);
            record.setAutoMarked(false);
            record.setRecordedBy(actor);
            toSave.add(record);
        }

        attendanceRecordRepository.saveAll(toSave);
        auditService.log("TEACHER_REGISTER_SAVED", "attendance_records", schoolClass.getId().toString(),
                Map.of(
                        "class", schoolClass.getDisplayName(),
                        "date", date.toString(),
                        "present", presentCount,
                        "absent", absentCount
                ));

        return new SaveRegisterResponse(
                schoolClass.getId(),
                schoolClass.getDisplayName(),
                date,
                toSave.size(),
                presentCount,
                absentCount
        );
    }

    // ------------------------------------------------------------------ Teacher: Log Exercise (Linked to Senior Master Targets)

    @Transactional
    public LogExerciseResponse logExercise(LogExerciseRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireTeacherAssignedToClassAndSubject(actorUserId, term.getId(), request.classId(), request.subjectId());
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        BigDecimal maxScore = request.maxScore() != null ? request.maxScore() : BigDecimal.valueOf(20);

        Assessment exercise = Assessment.builder()
                .academicYear(term.getAcademicYear())
                .term(term)
                .schoolClass(schoolClass)
                .subject(subject)
                .name(request.title().trim())
                .assessmentType(AssessmentType.COURSEWORK)
                .maxScore(maxScore)
                .weightPercentage(BigDecimal.valueOf(10))
                .status(AssessmentStatus.SUBMITTED)
                .createdBy(actor)
                .build();
        Assessment saved = assessmentRepository.save(exercise);

        int commentsSaved = 0;
        if (request.studentComments() != null && !request.studentComments().isEmpty()) {
            List<StudentMark> marks = new ArrayList<>();
            for (StudentExerciseCommentItem item : request.studentComments()) {
                Enrollment enrollment = enrollmentRepository.findById(item.enrollmentId()).orElse(null);
                if (enrollment == null) {
                    continue;
                }
                String comment = (item.comment() != null && !item.comment().isBlank())
                        ? item.comment().trim()
                        : (request.classComment() != null ? request.classComment().trim() : null);
                marks.add(StudentMark.builder()
                        .assessment(saved)
                        .enrollment(enrollment)
                        .rawScore(item.score())
                        .absent(false)
                        .teacherComment(comment)
                        .enteredBy(actor)
                        .build());
            }
            studentMarkRepository.saveAll(marks);
            commentsSaved = marks.size();
        }

        // Compute updated weekly actual vs Senior Master target
        OffsetDateTime weekCutoff = OffsetDateTime.now().minusDays(7);
        int weeklyActual = (int) assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId()).stream()
                .filter(a -> a.getAssessmentType() != AssessmentType.END_OF_TERM_PAPER)
                .filter(a -> a.getSchoolClass().getId().equals(schoolClass.getId())
                        && a.getSubject().getId().equals(subject.getId()))
                .filter(a -> a.getCreatedAt() == null || !a.getCreatedAt().isBefore(weekCutoff))
                .count();

        int weeklyTarget = exerciseTargetRepository
                .findByTermIdAndSchoolClassIdAndSubjectId(term.getId(), schoolClass.getId(), subject.getId())
                .map(ExerciseTarget::getWeeklyTarget)
                .orElse(3);
        int pct = weeklyTarget > 0 ? (int) Math.min(100L, Math.round((weeklyActual * 100.0) / weeklyTarget)) : 100;

        auditService.log("TEACHER_EXERCISE_LOGGED", "assessments", saved.getId().toString(),
                Map.of(
                        "class", schoolClass.getDisplayName(),
                        "subject", subject.getName(),
                        "title", saved.getName(),
                        "weeklyActual", weeklyActual,
                        "weeklyTarget", weeklyTarget
                ));

        return new LogExerciseResponse(
                saved.getId(),
                saved.getName(),
                schoolClass.getDisplayName(),
                subject.getName(),
                commentsSaved,
                weeklyActual,
                weeklyTarget,
                pct
        );
    }

    // ------------------------------------------------------------------ Teacher: Record Marks

    @Transactional
    public RecordMarksResponse recordMarks(RecordMarksRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireTeacherAssignedToClassAndSubject(actorUserId, term.getId(), request.classId(), request.subjectId());
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        AssessmentType type = parseAssessmentType(request.assessmentType());
        BigDecimal weight = request.weightPercentage() != null ? request.weightPercentage() : BigDecimal.valueOf(30);

        Assessment assessment = Assessment.builder()
                .academicYear(term.getAcademicYear())
                .term(term)
                .schoolClass(schoolClass)
                .subject(subject)
                .name(request.assessmentName().trim())
                .assessmentType(type)
                .maxScore(request.maxScore())
                .weightPercentage(weight)
                .status(AssessmentStatus.SUBMITTED)
                .createdBy(actor)
                .build();
        Assessment savedAssessment = assessmentRepository.save(assessment);

        List<StudentMark> toSave = new ArrayList<>();
        for (StudentMarkEntryItem item : request.marks()) {
            Enrollment enrollment = enrollmentRepository.findById(item.enrollmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + item.enrollmentId()));
            BigDecimal score = item.absent() ? null : item.rawScore();
            if (score != null && score.compareTo(request.maxScore()) > 0) {
                throw new BadRequestException("Score " + score + " exceeds maxScore " + request.maxScore());
            }
            toSave.add(StudentMark.builder()
                    .assessment(savedAssessment)
                    .enrollment(enrollment)
                    .rawScore(score)
                    .absent(item.absent())
                    .teacherComment(item.teacherComment() != null && !item.teacherComment().isBlank()
                            ? item.teacherComment().trim() : null)
                    .enteredBy(actor)
                    .build());
        }
        studentMarkRepository.saveAll(toSave);

        auditService.log("TEACHER_MARKS_RECORDED", "assessments", savedAssessment.getId().toString(),
                Map.of(
                        "class", schoolClass.getDisplayName(),
                        "subject", subject.getName(),
                        "assessment", savedAssessment.getName(),
                        "marksSaved", toSave.size()
                ));

        return new RecordMarksResponse(
                savedAssessment.getId(),
                savedAssessment.getName(),
                schoolClass.getDisplayName(),
                subject.getName(),
                toSave.size(),
                savedAssessment.getStatus().name()
        );
    }

    // ------------------------------------------------------------------ H.O.D.: Scoped Department Overview & Reports

    @Transactional(readOnly = true)
    public HodDepartmentOverviewResponse getHodDepartmentOverview(Long hodUserId) {
        Department dept = requireHodDepartment(hodUserId);
        Optional<Term> termOpt = resolveCurrentTerm();
        String termName = termOpt.map(Term::getName).orElse("Current Term");

        List<TeacherProfile> deptProfiles = teacherProfileRepository.findByActiveTrueOrderByIdAsc().stream()
                .filter(tp -> tp.getUser() != null && tp.getUser().isActive())
                .filter(tp -> isInDepartment(tp, dept))
                .toList();

        Set<Long> deptTeacherIds = new HashSet<>();
        for (TeacherProfile tp : deptProfiles) {
            deptTeacherIds.add(tp.getUser().getId());
        }

        if (termOpt.isEmpty()) {
            return new HodDepartmentOverviewResponse(
                    dept.getId(), dept.getName(), termName, deptProfiles.size(),
                    0, 0, 0, 0, 0, List.of(), List.of(), List.of()
            );
        }

        Term term = termOpt.get();
        LocalDate today = LocalDate.now(HARARE_ZONE);
        OffsetDateTime weekCutoff = OffsetDateTime.now().minusDays(7);

        List<TimetableSlot> allTermSlots = timetableSlotRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(term.getId());

        record ClassSubjectKey(Long classId, Long subjectId) {}
        Map<Long, Set<Long>> classesByTeacher = new HashMap<>();
        Map<Long, Set<ClassSubjectKey>> classSubjectsByTeacher = new HashMap<>();
        Set<Long> deptClassIds = new HashSet<>();

        for (TimetableSlot slot : allTermSlots) {
            if (slot.getTeacher() != null && deptTeacherIds.contains(slot.getTeacher().getId())) {
                Long tid = slot.getTeacher().getId();
                classesByTeacher.computeIfAbsent(tid, k -> new HashSet<>()).add(slot.getSchoolClass().getId());
                classSubjectsByTeacher.computeIfAbsent(tid, k -> new HashSet<>())
                        .add(new ClassSubjectKey(slot.getSchoolClass().getId(), slot.getSubject().getId()));
                deptClassIds.add(slot.getSchoolClass().getId());
            }
        }

        Set<Long> allMarkedToday = new HashSet<>(
                attendanceRecordRepository.findDistinctClassIdsMarkedOnDate(term.getId(), today));
        Set<Long> markedClassIdsToday = new HashSet<>();
        for (Long cid : deptClassIds) {
            if (allMarkedToday.contains(cid)) {
                markedClassIdsToday.add(cid);
            }
        }

        Map<ClassSubjectKey, Integer> weeklyTargetByKey = new HashMap<>();
        for (ExerciseTarget et : exerciseTargetRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(term.getId())) {
            weeklyTargetByKey.put(
                    new ClassSubjectKey(et.getSchoolClass().getId(), et.getSubject().getId()),
                    et.getWeeklyTarget());
        }

        List<Assessment> termAssessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());
        Map<ClassSubjectKey, Integer> weeklyActualByKey = new HashMap<>();
        Map<Long, Integer> assessmentsSubmittedByTeacher = new HashMap<>();
        List<HodAssessmentReviewItem> pendingAssessments = new ArrayList<>();

        for (Assessment a : termAssessments) {
            boolean belongsToDept = (a.getCreatedBy() != null && deptTeacherIds.contains(a.getCreatedBy().getId()))
                    || (a.getSubject() != null && a.getSubject().getDepartment() != null
                    && a.getSubject().getDepartment().equalsIgnoreCase(dept.getName()));
            if (!belongsToDept) {
                continue;
            }
            if (a.getCreatedBy() != null) {
                assessmentsSubmittedByTeacher.merge(a.getCreatedBy().getId(), 1, Integer::sum);
            }
            if (a.getAssessmentType() != AssessmentType.END_OF_TERM_PAPER
                    && (a.getCreatedAt() == null || !a.getCreatedAt().isBefore(weekCutoff))) {
                weeklyActualByKey.merge(
                        new ClassSubjectKey(a.getSchoolClass().getId(), a.getSubject().getId()),
                        1, Integer::sum);
            }
            if (a.getStatus() == AssessmentStatus.SUBMITTED || a.getStatus() == AssessmentStatus.DRAFT) {
                int marksCount = (int) studentMarkRepository.countByAssessmentId(a.getId());
                pendingAssessments.add(new HodAssessmentReviewItem(
                        a.getId(),
                        a.getName(),
                        a.getSchoolClass().getDisplayName(),
                        a.getSubject().getName(),
                        a.getCreatedBy() != null ? a.getCreatedBy().getFullName() : "Teacher",
                        a.getAssessmentType().name(),
                        a.getStatus().name(),
                        marksCount,
                        a.getCreatedAt()
                ));
            }
        }

        List<HodTeacherProgressItem> teacherItems = new ArrayList<>();
        long deptTotalActual = 0;
        long deptTotalTarget = 0;
        int deptTotalMarksSubmitted = 0;

        for (TeacherProfile tp : deptProfiles) {
            Long tid = tp.getUser().getId();
            Set<Long> tClasses = classesByTeacher.getOrDefault(tid, Set.of());
            int tMarked = (int) tClasses.stream().filter(markedClassIdsToday::contains).count();
            int tMarksCount = assessmentsSubmittedByTeacher.getOrDefault(tid, 0);
            deptTotalMarksSubmitted += tMarksCount;

            int tActual = 0;
            int tTarget = 0;
            for (ClassSubjectKey key : classSubjectsByTeacher.getOrDefault(tid, Set.of())) {
                int target = weeklyTargetByKey.getOrDefault(key, 3);
                int actual = weeklyActualByKey.getOrDefault(key, 0);
                tActual += actual;
                tTarget += target;
            }
            deptTotalActual += Math.min(tActual, tTarget);
            deptTotalTarget += tTarget;

            int tPct = tTarget > 0 ? (int) Math.min(100L, Math.round((tActual * 100.0) / tTarget)) : 0;
            boolean needsReminder = (!tClasses.isEmpty() && tMarked < tClasses.size()) || (tTarget > 0 && tPct < 70);

            teacherItems.add(new HodTeacherProgressItem(
                    tid,
                    tp.getUser().getFullName(),
                    tp.getEmployeeNumber() != null ? tp.getEmployeeNumber() : "STAFF",
                    tClasses.size(),
                    tMarked,
                    tMarksCount,
                    tActual,
                    tTarget,
                    tPct,
                    needsReminder
            ));
        }

        int deptRegPct = !deptClassIds.isEmpty()
                ? (int) Math.round((markedClassIdsToday.size() * 100.0) / deptClassIds.size())
                : 0;
        int deptExPct = deptTotalTarget > 0
                ? (int) Math.min(100L, Math.round((deptTotalActual * 100.0) / deptTotalTarget))
                : 0;

        List<DepartmentReportResponse> recentReports = departmentReportRepository
                .findByDepartmentIdOrderByCreatedAtDesc(dept.getId()).stream()
                .limit(10)
                .map(this::toReportResponse)
                .toList();

        return new HodDepartmentOverviewResponse(
                dept.getId(),
                dept.getName(),
                termName,
                deptProfiles.size(),
                markedClassIdsToday.size(),
                deptClassIds.size(),
                deptRegPct,
                deptTotalMarksSubmitted,
                deptExPct,
                teacherItems,
                pendingAssessments.stream().limit(20).toList(),
                recentReports
        );
    }

    @Transactional
    public HodAssessmentReviewItem verifyDepartmentAssessment(Long hodUserId, Long assessmentId) {
        Department dept = requireHodDepartment(hodUserId);
        User hod = userRepository.findById(hodUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + hodUserId));
        Assessment assessment = assessmentRepository.findById(assessmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Assessment not found: " + assessmentId));

        // Verify department scope
        boolean inDept = assessment.getSubject() != null
                && assessment.getSubject().getDepartment() != null
                && assessment.getSubject().getDepartment().equalsIgnoreCase(dept.getName());
        if (!inDept && assessment.getCreatedBy() != null) {
            TeacherProfile creatorProfile = teacherProfileRepository.findByUserId(assessment.getCreatedBy().getId())
                    .orElse(null);
            inDept = creatorProfile != null && isInDepartment(creatorProfile, dept);
        }
        if (!inDept) {
            throw new AccessDeniedException("This assessment is outside your assigned department.");
        }

        assessment.setStatus(AssessmentStatus.HOD_APPROVED);
        assessment.setApprovedBy(hod);
        assessment.setApprovedAt(OffsetDateTime.now());
        Assessment saved = assessmentRepository.save(assessment);

        auditService.log("HOD_ASSESSMENT_VERIFIED", "assessments", saved.getId().toString(),
                Map.of("department", dept.getName(), "assessment", saved.getName()));

        return new HodAssessmentReviewItem(
                saved.getId(),
                saved.getName(),
                saved.getSchoolClass().getDisplayName(),
                saved.getSubject().getName(),
                saved.getCreatedBy() != null ? saved.getCreatedBy().getFullName() : "Teacher",
                saved.getAssessmentType().name(),
                saved.getStatus().name(),
                (int) studentMarkRepository.countByAssessmentId(saved.getId()),
                saved.getCreatedAt()
        );
    }

    @Transactional
    public DepartmentReportResponse createDepartmentReport(Long hodUserId, CreateDepartmentReportRequest request) {
        Department dept = requireHodDepartment(hodUserId);
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        User hod = userRepository.findById(hodUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + hodUserId));

        DepartmentReport report = DepartmentReport.builder()
                .department(dept)
                .term(term)
                .submittedBy(hod)
                .title(request.title().trim())
                .summary(request.summary().trim())
                .recommendations(request.recommendations() != null && !request.recommendations().isBlank()
                        ? request.recommendations().trim() : null)
                .status("SUBMITTED")
                .build();
        DepartmentReport saved = departmentReportRepository.save(report);

        auditService.log("HOD_DEPARTMENT_REPORT_SUBMITTED", "department_reports", saved.getId().toString(),
                Map.of(
                        "department", dept.getName(),
                        "term", term.getName(),
                        "title", saved.getTitle(),
                        "routedTo", "DEPUTY_HEAD,HEAD"
                ));

        return toReportResponse(saved);
    }

    // ------------------------------------------------------------------ Helpers

    private void requireTeacherAssignedToClass(Long actorUserId, Long termId, Long classId) {
        User actor = userRepository.findWithRolesById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));
        boolean isLeadership = actor.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> "HEAD".equalsIgnoreCase(r)
                        || "DEPUTY_HEAD".equalsIgnoreCase(r)
                        || "SENIOR_MASTER".equalsIgnoreCase(r)
                        || "SENIOR_WOMAN".equalsIgnoreCase(r));
        if (isLeadership) {
            return;
        }
        boolean isHomeroomTeacher = schoolClassRepository.findById(classId)
                .map(c -> c.getClassTeacher() != null && c.getClassTeacher().getId().equals(actorUserId))
                .orElse(false);
        if (isHomeroomTeacher) {
            return;
        }
        boolean assignedOnTimetable = timetableSlotRepository
                .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(termId, actorUserId)
                .stream()
                .anyMatch(s -> s.getSchoolClass().getId().equals(classId));
        if (assignedOnTimetable) {
            return;
        }
        TeacherProfile tp = teacherProfileRepository.findByUserId(actorUserId).orElse(null);
        Optional<Term> termOpt = termRepository.findWithYearById(termId);
        boolean allocatedToClass = tp != null && termOpt.isPresent() && teacherAllocationRepository
                .findByTeacherIdAndAcademicYearId(tp.getId(), termOpt.get().getAcademicYear().getId())
                .stream()
                .anyMatch(a -> a.getSchoolClass().getId().equals(classId));
        if (!allocatedToClass) {
            throw new AccessDeniedException("You can only view or update classes assigned to you.");
        }
    }

    private void requireTeacherAssignedToClassAndSubject(
            Long actorUserId, Long termId, Long classId, Long subjectId) {
        User actor = userRepository.findWithRolesById(actorUserId).orElse(null);
        if (actor != null && actor.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> Set.of("HEAD", "DEPUTY_HEAD", "DEPUTY").contains(r))) {
            return;
        }
        boolean onTimetable = timetableSlotRepository
                .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(termId, actorUserId)
                .stream()
                .anyMatch(s -> s.getSchoolClass().getId().equals(classId)
                        && (s.getSubject().getId().equals(subjectId)
                            || (s.getSecondarySubject() != null && s.getSecondarySubject().getId().equals(subjectId))));
        if (onTimetable) {
            return;
        }
        TeacherProfile tp = teacherProfileRepository.findByUserId(actorUserId).orElse(null);
        Optional<Term> termOpt = termRepository.findWithYearById(termId);
        boolean allocated = tp != null && termOpt.isPresent() && teacherAllocationRepository
                .findByTeacherIdAndAcademicYearId(tp.getId(), termOpt.get().getAcademicYear().getId())
                .stream()
                .anyMatch(a -> a.getSchoolClass().getId().equals(classId) && a.getSubject().getId().equals(subjectId));
        if (!allocated) {
            throw new AccessDeniedException("You can only access or record data for your assigned classes and subjects.");
        }
    }

    private Department requireHodDepartment(Long userId) {
        User user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        TeacherProfile profile = teacherProfileRepository.findByUserId(userId).orElse(null);
        boolean hasHodRole = user.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> "HOD".equalsIgnoreCase(r));
        boolean isHod = (profile != null && profile.isHod()) || hasHodRole;
        if (!isHod) {
            throw new AccessDeniedException("Department oversight is restricted to assigned H.O.D.s.");
        }
        Department dept = resolveTeacherDepartment(profile);
        if (dept == null) {
            throw new BadRequestException("No department assigned to this H.O.D. yet.");
        }
        return dept;
    }

    private Department resolveTeacherDepartment(TeacherProfile profile) {
        if (profile == null) {
            return null;
        }
        if (profile.getDepartmentId() != null) {
            Optional<Department> byId = departmentRepository.findById(profile.getDepartmentId());
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (profile.getDepartment() != null && !profile.getDepartment().isBlank()) {
            return departmentRepository.findByNameIgnoreCase(profile.getDepartment().trim()).orElse(null);
        }
        return null;
    }

    private boolean isInDepartment(TeacherProfile tp, Department dept) {
        if (Objects.equals(tp.getDepartmentId(), dept.getId())) {
            return true;
        }
        return tp.getDepartment() != null && tp.getDepartment().trim().equalsIgnoreCase(dept.getName());
    }

    private Optional<Term> resolveCurrentTerm() {
        return termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
    }

    private TeacherLessonItem toLessonItem(TimetableSlot s, boolean registerMarkedToday) {
        String[] defaultTimes = PERIOD_TIMES.getOrDefault(s.getPeriodNumber(), new String[]{"07:15", "07:45"});
        String code = shortCode(s.getSubject());
        String display = (s.getDisplayCode() != null && !s.getDisplayCode().isBlank())
                ? s.getDisplayCode()
                : (s.getSecondarySubject() != null ? code + "/" + shortCode(s.getSecondarySubject()) : code);
        String fullSubject = s.getSecondarySubject() != null
                ? s.getSubject().getName() + " / " + s.getSecondarySubject().getName()
                : s.getSubject().getName();
        String startTime = s.getPeriod() != null
                ? s.getPeriod().getStartTime().toString().substring(0, 5)
                : (s.getStartTime() != null ? s.getStartTime() : defaultTimes[0]);
        String endTime = s.getPeriod() != null
                ? s.getPeriod().getEndTime().toString().substring(0, 5)
                : (s.getEndTime() != null ? s.getEndTime() : defaultTimes[1]);
        return new TeacherLessonItem(
                s.getId(),
                s.getSchoolClass().getId(),
                s.getSchoolClass().getDisplayName(),
                s.getSchoolClass().getFormLevel(),
                s.getSubject().getId(),
                code,
                fullSubject,
                display,
                s.getDayOfWeek(),
                s.getPeriodNumber(),
                startTime,
                endTime,
                s.getRoom(),
                registerMarkedToday
        );
    }

    private DepartmentReportResponse toReportResponse(DepartmentReport r) {
        return new DepartmentReportResponse(
                r.getId(),
                r.getDepartment().getId(),
                r.getDepartment().getName(),
                r.getTerm().getName(),
                r.getSubmittedBy().getFullName(),
                r.getTitle(),
                r.getSummary(),
                r.getRecommendations(),
                r.getStatus(),
                r.getCreatedAt()
        );
    }

    private static String shortCode(Subject s) {
        if (s == null) return "";
        if (s.getCode() != null && !s.getCode().isBlank()) return s.getCode().trim().toUpperCase(Locale.ROOT);
        String name = s.getName() != null ? s.getName().trim().toUpperCase(Locale.ROOT) : "";
        return name.length() <= 5 ? name : name.substring(0, 5);
    }

    private static AttendanceStatus parseAttendanceStatus(String raw) {
        try {
            return AttendanceStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            throw new BadRequestException("Invalid attendance status: " + raw);
        }
    }

    private static AssessmentType parseAssessmentType(String raw) {
        if (raw == null || raw.isBlank()) {
            return AssessmentType.MID_TERM;
        }
        try {
            return AssessmentType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            return AssessmentType.COURSEWORK;
        }
    }
}
