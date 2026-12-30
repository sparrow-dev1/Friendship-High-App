package com.friendshiphigh.parents;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.attendance.AttendanceRecord;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentGuardianRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class ParentPortalService {

    private final UserRepository userRepository;
    private final ParentRepository parentRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TermRepository termRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final SchoolRepository schoolRepository;

    public record ParentSubjectResultItem(
            Long subjectId,
            String subjectName,
            String assessmentName,
            String assessmentType,
            double score,
            double maxScore,
            int percentage,
            String grade,
            String teacherComment
    ) {
    }

    public record ParentChildSummary(
            Long studentId,
            String fullName,
            String admissionNumber,
            String className,
            String termName,
            int attendancePct,
            int presentDays,
            int absentDays,
            int passRatePct,
            int exercisesPct,
            int behaviourPct,
            List<ParentSubjectResultItem> termResults
    ) {
    }

    public record ParentDashboardResponse(
            String parentName,
            String phoneNumber,
            String schoolName,
            List<ParentChildSummary> children
    ) {
    }

    @Transactional(readOnly = true)
    public ParentDashboardResponse getParentDashboard(Long userId) {
        User parentUser = userRepository.findById(userId)
                .orElseThrow(() -> new AccessDeniedException("Authenticated parent account not found"));

        Long userSchoolId = parentUser.getSchoolId();
        String schoolName = userSchoolId != null
                ? schoolRepository.findById(userSchoolId).map(School::getName).orElse("School")
                : "School";

        Optional<Parent> parentOpt = parentRepository.findByUserId(userId);
        if (parentOpt.isEmpty()) {
            return new ParentDashboardResponse(
                    parentUser.getFullName(),
                    parentUser.getPhoneNumber(),
                    schoolName,
                    List.of()
            );
        }

        Parent parent = parentOpt.get();
        List<StudentGuardian> links = studentGuardianRepository.findByParentId(parent.getId());
        Optional<Term> activeTermOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        List<ParentChildSummary> children = new ArrayList<>();
        for (StudentGuardian link : links) {
            Student student = link.getStudent();
            if (student == null) continue;
            // Strict tenant isolation: never expose students from another school
            if (userSchoolId != null && !Objects.equals(student.getSchoolId(), userSchoolId)) {
                continue;
            }

            Enrollment enrollment = activeTermOpt
                    .flatMap(t -> enrollmentRepository.findByStudentIdAndTermId(student.getId(), t.getId()))
                    .or(() -> enrollmentRepository.findByStudentIdOrderByEnrolledDateDesc(student.getId()).stream().findFirst())
                    .orElse(null);

            String className = enrollment != null && enrollment.getSchoolClass() != null
                    ? enrollment.getSchoolClass().getDisplayName()
                    : "Unassigned";
            String termName = enrollment != null && enrollment.getTerm() != null
                    ? enrollment.getTerm().getName() + " (" + enrollment.getAcademicYear().getYearName() + ")"
                    : activeTermOpt.map(t -> t.getName() + " (" + t.getAcademicYear().getYearName() + ")").orElse("Current Term");

            int presentDays = 0;
            int absentDays = 0;
            int attendancePct = 100;
            int passRatePct = 0;
            int exercisesPct = 0;
            int behaviourPct = 100;
            List<ParentSubjectResultItem> results = new ArrayList<>();

            if (enrollment != null) {
                List<AttendanceRecord> attRecords = attendanceRecordRepository
                        .findByEnrollmentIdOrderByAttendanceDateDesc(enrollment.getId());
                for (AttendanceRecord r : attRecords) {
                    if (r.getStatus() == AttendanceStatus.ABSENT) {
                        absentDays++;
                    } else {
                        presentDays++;
                    }
                }
                int totalAtt = presentDays + absentDays;
                attendancePct = totalAtt > 0 ? (int) Math.round((presentDays * 100.0) / totalAtt) : 100;
                behaviourPct = attendancePct;

                List<StudentMark> marks = studentMarkRepository
                        .findByEnrollmentIdOrderByUpdatedAtDesc(enrollment.getId());

                int gradedCount = 0;
                int passCount = 0;
                int exerciseCount = 0;
                Map<Long, ParentSubjectResultItem> latestBySubject = new LinkedHashMap<>();

                for (StudentMark m : marks) {
                    Assessment a = m.getAssessment();
                    if (a == null || a.getSubject() == null) continue;
                    if (!m.isAbsent() && m.getRawScore() != null && a.getMaxScore() != null
                            && a.getMaxScore().compareTo(BigDecimal.ZERO) > 0) {
                        double score = m.getRawScore().doubleValue();
                        double max = a.getMaxScore().doubleValue();
                        int pct = (int) Math.min(100L, Math.round((score * 100.0) / max));
                        gradedCount++;
                        if (pct >= 50) {
                            passCount++;
                        }
                        if (a.getAssessmentType() != AssessmentType.END_OF_TERM_PAPER) {
                            exerciseCount++;
                        }
                        results.add(new ParentSubjectResultItem(
                                a.getSubject().getId(),
                                a.getSubject().getName(),
                                a.getName(),
                                a.getAssessmentType().name(),
                                score,
                                max,
                                pct,
                                computeGrade(pct),
                                m.getTeacherComment()
                        ));
                        latestBySubject.putIfAbsent(a.getSubject().getId(), results.get(results.size() - 1));
                    }
                }

                if (gradedCount > 0) {
                    passRatePct = (int) Math.round((passCount * 100.0) / gradedCount);
                }
                exercisesPct = Math.min(100, exerciseCount * 20);
            }

            results.sort(Comparator.comparing(ParentSubjectResultItem::subjectName));
            children.add(new ParentChildSummary(
                    student.getId(),
                    student.getFirstName() + " " + student.getLastName(),
                    student.getAdmissionNumber(),
                    className,
                    termName,
                    attendancePct,
                    presentDays,
                    absentDays,
                    passRatePct,
                    exercisesPct,
                    behaviourPct,
                    results
            ));
        }

        return new ParentDashboardResponse(
                parentUser.getFullName(),
                parentUser.getPhoneNumber(),
                schoolName,
                children
        );
    }

    private static String computeGrade(int pct) {
        if (pct >= 75) return "A";
        if (pct >= 65) return "B";
        if (pct >= 50) return "C";
        if (pct >= 40) return "D";
        return "U";
    }
}
