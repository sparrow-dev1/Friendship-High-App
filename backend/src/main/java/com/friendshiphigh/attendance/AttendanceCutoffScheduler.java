package com.friendshiphigh.attendance;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.notifications.AppNotificationService;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
@Slf4j
@RequiredArgsConstructor
public class AttendanceCutoffScheduler {

    private static final ZoneId HARARE_ZONE = ZoneId.of("Africa/Harare");
    private static final Set<String> TRACKED_STAFF_ROLES = Set.of(
            "HEAD", "DEPUTY", "DEPUTY_HEAD", "SENIOR_TEACHER", "SENIOR_MASTER", "SENIOR_WOMAN", "HOD", "TEACHER"
    );
    private static final Set<String> LEADERSHIP_ALERT_ROLES = Set.of("HEAD", "DEPUTY", "DEPUTY_HEAD");

    private final SchoolRepository schoolRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final StaffAttendanceCheckinRepository staffAttendanceCheckinRepository;
    private final UserRepository userRepository;
    private final AppNotificationService notificationService;

    /**
     * 9:30 AM CAT weekday pre-cutoff reminder for unmarked class registers and staff GPS check-ins.
     */
    @Scheduled(cron = "0 30 9 * * MON-FRI", zone = "Africa/Harare")
    @Transactional
    public void sendPreCutoffReminders() {
        LocalDate today = LocalDate.now(HARARE_ZONE);
        TenantContext.runBypassingTenantFilter(() -> {
            List<School> activeSchools = schoolRepository.findAllByOrderByNameAsc().stream()
                    .filter(s -> !"INACTIVE".equalsIgnoreCase(s.getStatus()))
                    .toList();

            for (School school : activeSchools) {
                Long schoolId = school.getId();
                List<User> schoolUsers = userRepository.findBySchoolIdOrderByFullNameAsc(schoolId);

                // 1. Remind class teachers whose homeroom register is still unmarked
                termRepository.findAllByOrderByStartDateDesc().stream()
                        .filter(t -> t.isCurrent() && (t.getSchoolId() == null || t.getSchoolId().equals(schoolId)))
                        .findFirst()
                        .ifPresent(term -> {
                            Set<Long> markedClassIds = new HashSet<>(
                                    attendanceRecordRepository.findDistinctClassIdsMarkedOnDate(term.getId(), today));
                            List<SchoolClass> classes = schoolClassRepository
                                    .findByActiveTrueOrderByFormLevelAscStreamNameAsc().stream()
                                    .filter(c -> schoolId.equals(c.getSchoolId()))
                                    .toList();
                            for (SchoolClass cls : classes) {
                                if (!markedClassIds.contains(cls.getId()) && cls.getClassTeacher() != null) {
                                    notificationService.createAndSend(
                                            schoolId,
                                            cls.getClassTeacher(),
                                            null,
                                            "Register Reminder (9:30 AM)",
                                            "Please mark today's attendance register for " + cls.getDisplayName()
                                                    + " before the 10:00 AM auto-absent cutoff.",
                                            "REGISTER_ALERT"
                                    );
                                }
                            }
                        });

                // 2. Remind staff who have not checked in via GPS yet
                for (User u : schoolUsers) {
                    if (!u.isActive() || !hasAnyRole(u, TRACKED_STAFF_ROLES)) continue;
                    boolean checkedIn = staffAttendanceCheckinRepository
                            .findByUserIdAndCheckinDate(u.getId(), today)
                            .isPresent();
                    if (!checkedIn) {
                        notificationService.createAndSend(
                                schoolId,
                                u,
                                null,
                                "GPS Attendance Reminder (9:30 AM)",
                                "Please complete your campus GPS check-in before the 10:00 AM cutoff.",
                                "ATTENDANCE_ALERT"
                        );
                    }
                }
            }
            return null;
        });
    }

    /**
     * 10:00 AM CAT weekday auto-absent cutoff for unmarked student registers and unchecked-in staff.
     */
    @Scheduled(cron = "0 0 10 * * MON-FRI", zone = "Africa/Harare")
    @Transactional
    public void runTenAmAutoAbsentCutoff() {
        LocalDate today = LocalDate.now(HARARE_ZONE);
        OffsetDateTime now = OffsetDateTime.now(HARARE_ZONE);

        TenantContext.runBypassingTenantFilter(() -> {
            List<School> activeSchools = schoolRepository.findAllByOrderByNameAsc().stream()
                    .filter(s -> !"INACTIVE".equalsIgnoreCase(s.getStatus()))
                    .toList();

            for (School school : activeSchools) {
                Long schoolId = school.getId();
                List<User> schoolUsers = userRepository.findBySchoolIdOrderByFullNameAsc(schoolId);
                User fallbackRecorder = schoolUsers.stream()
                        .filter(u -> u.isActive() && hasAnyRole(u, LEADERSHIP_ALERT_ROLES))
                        .findFirst()
                        .orElse(schoolUsers.isEmpty() ? null : schoolUsers.get(0));

                int autoMarkedClasses = 0;
                int autoMarkedStudents = 0;

                if (fallbackRecorder != null) {
                    Term activeTerm = termRepository.findAllByOrderByStartDateDesc().stream()
                            .filter(t -> t.isCurrent() && (t.getSchoolId() == null || t.getSchoolId().equals(schoolId)))
                            .findFirst()
                            .orElse(null);

                    if (activeTerm != null) {
                        Set<Long> markedClassIds = new HashSet<>(
                                attendanceRecordRepository.findDistinctClassIdsMarkedOnDate(activeTerm.getId(), today));
                        List<SchoolClass> classes = schoolClassRepository
                                .findByActiveTrueOrderByFormLevelAscStreamNameAsc().stream()
                                .filter(c -> schoolId.equals(c.getSchoolId()))
                                .toList();

                        for (SchoolClass cls : classes) {
                            if (markedClassIds.contains(cls.getId())) continue;
                            List<Enrollment> enrollments = enrollmentRepository
                                    .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                                            activeTerm.getId(), cls.getId());
                            if (enrollments.isEmpty()) continue;

                            User recorder = cls.getClassTeacher() != null ? cls.getClassTeacher() : fallbackRecorder;
                            List<AttendanceRecord> batch = new ArrayList<>();
                            for (Enrollment e : enrollments) {
                                if (e.getStudent() == null || !"ACTIVE".equalsIgnoreCase(e.getStudent().getStatus())) {
                                    continue;
                                }
                                batch.add(AttendanceRecord.builder()
                                        .schoolId(schoolId)
                                        .enrollment(e)
                                        .attendanceDate(today)
                                        .status(AttendanceStatus.ABSENT)
                                        .remarks("Auto-marked absent at 10:00 AM cutoff")
                                        .autoMarked(true)
                                        .recordedBy(recorder)
                                        .build());
                            }
                            if (!batch.isEmpty()) {
                                attendanceRecordRepository.saveAll(batch);
                                autoMarkedClasses++;
                                autoMarkedStudents += batch.size();
                            }
                        }
                    }
                }

                int autoMarkedStaff = 0;
                for (User u : schoolUsers) {
                    if (!u.isActive() || !hasAnyRole(u, TRACKED_STAFF_ROLES)) continue;
                    if (staffAttendanceCheckinRepository.findByUserIdAndCheckinDate(u.getId(), today).isPresent()) {
                        continue;
                    }
                    staffAttendanceCheckinRepository.save(StaffAttendanceCheckin.builder()
                            .schoolId(schoolId)
                            .user(u)
                            .checkinDate(today)
                            .checkedInAt(now)
                            .method("AUTO_CUTOFF_10AM")
                            .status("ABSENT")
                            .autoMarked(true)
                            .build());
                    autoMarkedStaff++;
                }

                if (autoMarkedClasses > 0 || autoMarkedStaff > 0) {
                    String summary = String.format(
                            "10:00 AM Attendance Cutoff: %d unmarked class(es) (%d student(s)) and %d staff member(s) were auto-marked absent.",
                            autoMarkedClasses, autoMarkedStudents, autoMarkedStaff
                    );
                    for (User leader : schoolUsers) {
                        if (leader.isActive() && hasAnyRole(leader, LEADERSHIP_ALERT_ROLES)) {
                            notificationService.createAndSend(
                                    schoolId,
                                    leader,
                                    null,
                                    "10:00 AM Auto-Absent Summary",
                                    summary,
                                    "ATTENDANCE_ALERT"
                            );
                        }
                    }
                }
            }
            return null;
        });
        log.info("Completed 10:00 AM CAT auto-absent attendance cutoff for {}", today);
    }

    private static boolean hasAnyRole(User user, Set<String> targetRoles) {
        return user.getRoles().stream()
                .map(Role::getName)
                .anyMatch(targetRoles::contains);
    }
}
