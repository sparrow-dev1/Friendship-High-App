package com.friendshiphigh.ai;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.TeacherAllocation;
import com.friendshiphigh.academics.TeacherAllocationRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.attendance.AttendanceService;
import com.friendshiphigh.attendance.dto.AttendanceDtos.AtRiskAbsenteeResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.StudentAttendanceSummaryResponse;
import com.friendshiphigh.finance.FinanceService;
import com.friendshiphigh.finance.PaymentStatus;
import com.friendshiphigh.finance.dto.FinanceDtos.CurrencyBalance;
import com.friendshiphigh.finance.dto.FinanceDtos.CurrencyDailySummary;
import com.friendshiphigh.finance.dto.FinanceDtos.DailySummaryResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.StudentStatementResponse;
import com.friendshiphigh.head.HeadService;
import com.friendshiphigh.head.dto.HeadDtos.ClassRegisterStatusItem;
import com.friendshiphigh.head.dto.HeadDtos.DeputyDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadFolderResponse;
import com.friendshiphigh.head.dto.HeadDtos.MarksProgressResponse;
import com.friendshiphigh.head.dto.HeadDtos.StaffDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffMemberResponse;
import com.friendshiphigh.head.dto.HeadDtos.SubjectMarksProgressItem;
import com.friendshiphigh.marks.AssessmentStatus;
import com.friendshiphigh.marks.MarksService;
import com.friendshiphigh.marks.dto.MarksDtos.AssessmentResponse;
import com.friendshiphigh.marks.dto.MarksDtos.SubjectReportLine;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCardResponse;
import com.friendshiphigh.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Gathers ONLY the live database metrics that the authenticated user's roles are
 * permitted to view before any prompt is sent to Gemini.
 *
 * <ul>
 *   <li>Finance totals are NEVER passed to {@code TEACHER}, {@code HOD}, {@code SENIOR_MASTER},
 *       {@code SENIOR_WOMAN}, {@code PARENT}, or {@code STUDENT}.</li>
 *   <li>{@code PARENT} and {@code STUDENT} ONLY receive data for their own linked student enrollments,
 *       and ONLY {@code PUBLISHED} report cards.</li>
 *   <li>{@code TEACHER} (without leadership roles) ONLY receives data for their own allocated classes/subjects.</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
public class RoleScopedContextBuilder {

    private static final Set<String> FINANCE_ROLES = Set.of("HEAD", "BURSAR", "ACCOUNTS_CLERK", "SDC");
    private static final Set<String> SCHOOL_ACADEMIC_ROLES = Set.of(
            "HEAD", "DEPUTY_HEAD", "SENIOR_MASTER", "SENIOR_WOMAN", "HOD", "GOVERNMENT");
    private static final Set<String> ALL_STAFF_ROLES = Set.of(
            "HEAD", "DEPUTY_HEAD", "SENIOR_MASTER", "SENIOR_WOMAN", "HOD", "BURSAR",
            "ACCOUNTS_CLERK", "SDC", "GOVERNMENT", "TEACHER", "RECEPTIONIST");

    private final TermRepository termRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final FinanceService financeService;
    private final AttendanceService attendanceService;
    private final MarksService marksService;
    private final HeadService headService;

    public record ScopedContext(List<String> scopesUsed, String formattedContext) {
    }

    @Transactional(readOnly = true)
    public ScopedContext buildFor(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails user)) {
            throw new AccessDeniedException("Authenticated user is required");
        }

        List<String> roles = user.getRoles();
        List<String> scopesUsed = new ArrayList<>();
        StringBuilder ctx = new StringBuilder();

        ctx.append("=== FRIENDSHIP HIGH SCHOOL LIVE CONTEXT ===\n");
        ctx.append("User: ").append(user.getFullName()).append(" (Roles: ").append(String.join(", ", roles)).append(")\n");

        Optional<Term> currentTermOpt = termRepository.findByCurrentTrue();
        currentTermOpt.ifPresent(term -> ctx.append("Current Term: ")
                .append(term.getName())
                .append(" (Academic Year: ")
                .append(term.getAcademicYear().getYearName())
                .append(", ")
                .append(term.getStartDate())
                .append(" to ")
                .append(term.getEndDate())
                .append(")\n"));

        boolean isStaff = hasAnyRole(roles, ALL_STAFF_ROLES);

        // 1. Finance scope (strictly finance-authorized roles only)
        if (hasAnyRole(roles, FINANCE_ROLES)) {
            scopesUsed.add("FINANCE_SUMMARY");
            appendFinanceContext(ctx);
        }

        // 2. School-wide attendance & academics scope (leadership, HOD, welfare, government)
        if (hasAnyRole(roles, SCHOOL_ACADEMIC_ROLES) && currentTermOpt.isPresent()) {
            scopesUsed.add("SCHOOL_ATTENDANCE_AND_WELFARE");
            scopesUsed.add("SCHOOL_ACADEMICS_WORKFLOW");
            appendSchoolAcademicAndWelfareContext(ctx, currentTermOpt.get());
        } else if (roles.contains("TEACHER") && currentTermOpt.isPresent()) {
            // 3. Scoped teacher context (allocated classes & subjects only)
            scopesUsed.add("TEACHER_ALLOCATED_CLASSES");
            appendScopedTeacherContext(ctx, user.getId(), currentTermOpt.get());
        }

        // 2b. Full HEAD executive directory (staff, students, marks progress, filing cabinet folders)
        if (roles.contains("HEAD")) {
            scopesUsed.add("HEAD_FULL_SCHOOL_DIRECTORY");
            appendHeadExecutiveContext(ctx, currentTermOpt.orElse(null));
        } else if (roles.contains("DEPUTY_HEAD")) {
            // 2c. Scoped DEPUTY_HEAD operational context (strictly NO finance, BEAM, or salary/contracts)
            scopesUsed.add("DEPUTY_OPERATIONS_SCOPE");
            appendDeputyOperationsContext(ctx);
        }

        // 3b. Strict RECEPTIONIST operational boundary (non-sensitive school info ONLY)
        if (roles.contains("RECEPTIONIST")
                && !hasAnyRole(roles, FINANCE_ROLES)
                && !hasAnyRole(roles, SCHOOL_ACADEMIC_ROLES)
                && !roles.contains("TEACHER")) {
            scopesUsed.add("RECEPTIONIST_OPERATIONAL_INFO");
            appendReceptionistOperationalContext(ctx, currentTermOpt.orElse(null));
        }

        // 4. Parent / Student portal scope (own linked student(s) only, published report cards only)
        if (!isStaff && (roles.contains("PARENT") || roles.contains("STUDENT"))) {
            scopesUsed.add(roles.contains("PARENT") ? "PARENT_LINKED_STUDENTS" : "STUDENT_OWN_RECORD");
            appendPortalStudentContext(ctx, user);
        }

        if (scopesUsed.isEmpty()) {
            scopesUsed.add("BASIC_PROFILE");
            ctx.append("\nNo additional live module data is available for your role.\n");
        }

        return new ScopedContext(List.copyOf(scopesUsed), ctx.toString());
    }

    private void appendFinanceContext(StringBuilder ctx) {
        ctx.append("\n--- FINANCE SUMMARY (TODAY) ---\n");
        DailySummaryResponse summary = financeService.getDailySummary(null);
        ctx.append("Date: ").append(summary.date()).append(" (").append(summary.timeZone()).append(")\n");
        for (CurrencyDailySummary c : summary.currencies()) {
            ctx.append(String.format(
                    "- %s: Gross=%s, Reversals=%s, Net=%s, VerifiedCount=%d, PendingCount=%d, PendingAmount=%s%n",
                    c.currency(), c.grossCollected(), c.reversals(), c.netCollected(),
                    c.verifiedCount(), c.pendingCapturedCount(), c.pendingCapturedAmount()));
        }
        int totalPendingVerification = financeService.listPayments(PaymentStatus.PENDING_VERIFICATION, null).size();
        ctx.append("Total payments currently awaiting Bursar/Head verification: ").append(totalPendingVerification).append("\n");
    }

    private void appendSchoolAcademicAndWelfareContext(StringBuilder ctx, Term currentTerm) {
        List<Enrollment> enrollments = enrollmentRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(currentTerm.getId());

        ctx.append("\n--- ATTENDANCE & WELFARE (").append(currentTerm.getName()).append(") ---\n");
        ctx.append("Total enrolled students this term: ").append(enrollments.size()).append("\n");

        List<AtRiskAbsenteeResponse> atRisk = attendanceService.getAtRiskAbsentees(currentTerm.getId(), 3);
        ctx.append("At-risk absentees (>= 3 unexcused absences): ").append(atRisk.size()).append("\n");
        atRisk.stream().limit(15).forEach(a -> ctx.append(String.format(
                "- %s (%s, %s): %d unexcused absences out of %d days recorded (last absence: %s)%n",
                a.studentName(), a.admissionNumber(), a.className(),
                a.unexcusedAbsences(), a.totalDaysRecorded(), a.lastAbsenceDate())));

        ctx.append("\n--- ASSESSMENTS & APPROVAL WORKFLOW (").append(currentTerm.getName()).append(") ---\n");
        List<AssessmentResponse> assessments = marksService.listAssessments(currentTerm.getId(), null, null, null);
        Map<AssessmentStatus, Long> counts = new EnumMap<>(AssessmentStatus.class);
        for (AssessmentStatus s : AssessmentStatus.values()) {
            counts.put(s, 0L);
        }
        for (AssessmentResponse a : assessments) {
            counts.merge(a.status(), 1L, Long::sum);
        }
        ctx.append("Total assessments: ").append(assessments.size())
                .append(" | DRAFT=").append(counts.get(AssessmentStatus.DRAFT))
                .append(", SUBMITTED(awaiting HOD)=").append(counts.get(AssessmentStatus.SUBMITTED))
                .append(", HOD_APPROVED(awaiting Publish)=").append(counts.get(AssessmentStatus.HOD_APPROVED))
                .append(", PUBLISHED=").append(counts.get(AssessmentStatus.PUBLISHED))
                .append("\n");

        assessments.stream()
                .filter(a -> a.status() == AssessmentStatus.SUBMITTED || a.status() == AssessmentStatus.HOD_APPROVED)
                .limit(15)
                .forEach(a -> ctx.append(String.format(
                        "- [%s] %s | %s - %s (weight %s%%, max %s)%n",
                        a.status(), a.name(), a.className(), a.subjectName(), a.weightPercentage(), a.maxScore())));
    }

    private void appendHeadExecutiveContext(StringBuilder ctx, Term currentTerm) {
        ctx.append("\n--- HEADMASTER STAFF & TEACHER DIRECTORY ---\n");
        List<StaffMemberResponse> staff = headService.listStaffMembers();
        ctx.append("Total staff accounts: ").append(staff.size()).append("\n");
        for (StaffMemberResponse s : staff.stream().limit(50).toList()) {
            ctx.append(String.format("- %s (@%s) | Roles: %s | Active: %s%n",
                    s.fullName(), s.username(), String.join(", ", s.roles()), s.active()));
        }

        ctx.append("\n--- SCHOOL-WIDE MARKS PROGRESS (EXERCISES vs END-OF-TERM) ---\n");
        MarksProgressResponse progress = headService.getMarksProgress();
        ctx.append(String.format("Overall: %d%% | Exercises: %d%% (%d assessments) | End-of-Term: %d%% (%d assessments)%n",
                progress.overallCompletionPct(),
                progress.exerciseCompletionPct(), progress.exerciseAssessmentsTotal(),
                progress.endOfTermCompletionPct(), progress.endOfTermAssessmentsTotal()));
        for (SubjectMarksProgressItem item : progress.breakdown().stream().limit(30).toList()) {
            ctx.append(String.format("- %s | %s: Exercises %d%% (%d/%d), End-of-Term %d%% (%d/%d), Overall %d%%%n",
                    item.className(), item.subjectName(),
                    item.exerciseCompletionPct(), item.exerciseMarksEntered(), item.exerciseMarksExpected(),
                    item.endOfTermCompletionPct(), item.endOfTermMarksEntered(), item.endOfTermMarksExpected(),
                    item.overallCompletionPct()));
        }

        if (currentTerm != null) {
            List<Enrollment> enrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(
                            currentTerm.getId());
            ctx.append("\n--- ENROLLED STUDENTS DIRECTORY (").append(currentTerm.getName()).append(") ---\n");
            ctx.append("Total enrolled students: ").append(enrollments.size()).append("\n");
            for (Enrollment e : enrollments.stream().limit(100).toList()) {
                ctx.append(String.format("- %s %s (%s) | %s | EnrollmentID=%d%n",
                        e.getStudent().getFirstName(),
                        e.getStudent().getLastName(),
                        e.getStudent().getAdmissionNumber(),
                        e.getSchoolClass().getDisplayName(),
                        e.getId()));
            }
        }

        List<HeadFolderResponse> folders = headService.listFolders();
        ctx.append("\n--- HEADMASTER FILING CABINET FOLDERS ---\n");
        for (HeadFolderResponse f : folders) {
            ctx.append(String.format("- %s (%d documents)%n", f.name(), f.documentCount()));
        }
    }

    private void appendDeputyOperationsContext(StringBuilder ctx) {
        ctx.append("\n--- DEPUTY HEAD DAILY OPERATIONS SCOPE ---\n");
        ctx.append("STRICT DATA BOUNDARY: You may ONLY use academic, register, relief, and timetable records below.\n");
        ctx.append("NEVER reveal, discuss, or infer Bursar fee balances, payment receipts, BEAM records, or staff salaries/contracts.\n");

        DeputyDashboardResponse dep = headService.getDeputyDashboard();
        ctx.append(String.format("\nDaily Registers Today: %d/%d classes marked (%d%%)%n",
                dep.registersMarkedCount(), dep.totalClassesCount(), dep.registerCompletionPct()));
        List<ClassRegisterStatusItem> unmarked = dep.classRegisterStatuses().stream()
                .filter(c -> !c.markedToday())
                .toList();
        if (!unmarked.isEmpty()) {
            ctx.append("Unmarked Registers Today:\n");
            for (ClassRegisterStatusItem c : unmarked) {
                ctx.append(String.format("- %s (Teacher: %s)%n", c.className(), c.teacherName()));
            }
        }

        ctx.append(String.format("Attendance Summary Today: Staff %d Present / %d Absent | Students %d Present / %d Absent%n",
                dep.staffAttendanceToday().present(), dep.staffAttendanceToday().absent(),
                dep.studentAttendanceToday().present(), dep.studentAttendanceToday().absent()));

        MarksProgressResponse progress = headService.getMarksProgress();
        ctx.append(String.format("\nMarks Submission Progress: Overall %d%% | Exercises %d%% | End-of-Term %d%%%n",
                progress.overallCompletionPct(), progress.exerciseCompletionPct(), progress.endOfTermCompletionPct()));
        for (SubjectMarksProgressItem item : progress.breakdown().stream().limit(25).toList()) {
            ctx.append(String.format("- %s | %s: %d%% overall%n",
                    item.className(), item.subjectName(), item.overallCompletionPct()));
        }

        ctx.append("\nActive Teacher Class Loads:\n");
        List<StaffDirectoryItem> staff = headService.getDirectory().staff().stream()
                .filter(s -> s.active() && "ACTIVE".equalsIgnoreCase(s.status()))
                .limit(35)
                .toList();
        for (StaffDirectoryItem s : staff) {
            ctx.append(String.format("- %s (%s, %s): Classes=[%s], Subjects=[%s]%n",
                    s.fullName(), s.ecNumber(), s.department(),
                    String.join(", ", s.assignedClasses()),
                    String.join(", ", s.subjects())));
        }

        ctx.append("\nDeputy Head Folders (for filing memos, relief rosters, and reports):\n");
        for (HeadFolderResponse f : headService.listFolders("DEPUTY")) {
            ctx.append(String.format("- %s (%d documents%s)%n",
                    f.name(), f.documentCount(), f.readOnly() ? ", READ-ONLY" : ""));
        }
    }

    private void appendScopedTeacherContext(StringBuilder ctx, Long userId, Term currentTerm) {
        ctx.append("\n--- YOUR ALLOCATED CLASSES & SUBJECTS (").append(currentTerm.getName()).append(") ---\n");
        Optional<TeacherProfile> profileOpt = teacherProfileRepository.findByUserId(userId)
                .filter(TeacherProfile::isActive);
        if (profileOpt.isEmpty()) {
            ctx.append("No active teacher profile found.\n");
            return;
        }

        List<TeacherAllocation> allocations = teacherAllocationRepository
                .findByTeacherIdAndAcademicYearId(profileOpt.get().getId(), currentTerm.getAcademicYear().getId());
        if (allocations.isEmpty()) {
            ctx.append("You currently have no class/subject allocations for this academic year.\n");
            return;
        }

        for (TeacherAllocation alloc : allocations) {
            long studentCount = enrollmentRepository.countByTermIdAndSchoolClassId(
                    currentTerm.getId(), alloc.getSchoolClass().getId());
            List<AssessmentResponse> subjectAssessments = marksService.listAssessments(
                    currentTerm.getId(), alloc.getSchoolClass().getId(), alloc.getSubject().getId(), null);

            ctx.append(String.format("- %s | %s (%d enrolled students, %d assessments):%n",
                    alloc.getSchoolClass().getDisplayName(), alloc.getSubject().getName(),
                    studentCount, subjectAssessments.size()));
            for (AssessmentResponse a : subjectAssessments) {
                ctx.append(String.format("    * %s [%s] max=%s, weight=%s%%%n",
                        a.name(), a.status(), a.maxScore(), a.weightPercentage()));
            }
        }
    }

    private void appendReceptionistOperationalContext(StringBuilder ctx, Term currentTerm) {
        ctx.append("\n--- SCHOOL OPERATIONAL INFORMATION (RECEPTIONIST SCOPE) ---\n");
        ctx.append("STRICT DATA BOUNDARY: You may ONLY answer using non-sensitive school operational facts below.\n");
        ctx.append("NEVER provide, discuss, or infer fee balances, payment history, BEAM data, medical conditions, ")
                .append("ID/birth certificate numbers, parent phone numbers, disciplinary records, exam marks, or staff salaries.\n");

        ctx.append("\nSchool Hours:\n");
        ctx.append("- Reception & Front Office: Monday to Friday, 07:30 - 16:30 (CAT)\n");
        ctx.append("- Academic Lessons: Monday to Friday, 07:30 - 15:30\n");

        ctx.append("\nOffice Directory:\n");
        ctx.append("- Front Office / Reception: General enquiries, visitor check-in, enrolment form intake\n");
        ctx.append("- Accounts / Bursar's Office: Fee structures, deposit verification, receipts, and account statements\n");
        ctx.append("- Head & Deputy Head's Office: School administration, admissions approvals, official letters\n");
        ctx.append("- Senior Master & Senior Woman's Offices: Academic scheduling, student welfare, and pastoral care\n");
        ctx.append("- Heads of Department (HODs): Subject-specific academic enquiries\n");

        ctx.append("\nAcademic Calendar & Term Dates:\n");
        List<Term> terms = currentTerm != null
                ? termRepository.findByAcademicYearIdOrderByStartDateAsc(currentTerm.getAcademicYear().getId())
                : termRepository.findAllByOrderByStartDateDesc();
        if (terms.isEmpty()) {
            ctx.append("- No term dates configured yet.\n");
        } else {
            for (Term t : terms) {
                ctx.append(String.format("- %s (%s): %s to %s%s%n",
                        t.getName(),
                        t.getAcademicYear().getYearName(),
                        t.getStartDate(),
                        t.getEndDate(),
                        t.isCurrent() ? " [CURRENT]" : ""));
            }
        }
    }

    private void appendPortalStudentContext(StringBuilder ctx, CustomUserDetails user) {
        Map<Long, Enrollment> linkedEnrollments = new LinkedHashMap<>();
        if (user.getRoles().contains("PARENT")) {
            for (Enrollment e : enrollmentRepository.findByGuardianUserId(user.getId())) {
                linkedEnrollments.putIfAbsent(e.getId(), e);
            }
        }
        if (user.getRoles().contains("STUDENT")) {
            for (Enrollment e : enrollmentRepository.findByStudentUserIdOrderByEnrolledDateDesc(user.getId())) {
                linkedEnrollments.putIfAbsent(e.getId(), e);
            }
        }

        ctx.append("\n--- LINKED STUDENT RECORDS ---\n");
        if (linkedEnrollments.isEmpty()) {
            ctx.append("No linked student enrollments found for your account.\n");
            return;
        }

        for (Enrollment enrollment : linkedEnrollments.values().stream().limit(5).toList()) {
            ctx.append(String.format("Student: %s %s (%s) | %s | %s (%s)%n",
                    enrollment.getStudent().getFirstName(),
                    enrollment.getStudent().getLastName(),
                    enrollment.getStudent().getAdmissionNumber(),
                    enrollment.getSchoolClass().getDisplayName(),
                    enrollment.getTerm().getName(),
                    enrollment.getAcademicYear().getYearName()));

            // Own attendance summary
            StudentAttendanceSummaryResponse att = attendanceService.getStudentAttendance(enrollment.getId());
            ctx.append(String.format("  Attendance: Present=%d, Late=%d, Absent=%d, Excused=%d (Total days=%d)%n",
                    att.daysPresent(), att.daysLate(), att.daysAbsent(), att.daysExcused(), att.totalDaysRecorded()));

            // Own published report card only
            try {
                TermReportCardResponse rc = marksService.getTermReportCard(enrollment.getId(), true);
                ctx.append(String.format("  Published Report Card: OverallAvg=%s%% (Grade %s), Position=%s/%s%n",
                        rc.overallAverage(), rc.overallGrade(), rc.classPosition(), rc.classSize()));
                for (SubjectReportLine s : rc.subjects()) {
                    ctx.append(String.format("    * %s: %s%% (Grade %s - %s)%n",
                            s.subjectName(), s.weightedPercentage(), s.grade(), s.gradeDescriptor()));
                }
            } catch (AccessDeniedException ex) {
                ctx.append("  Report Card: Not yet published.\n");
            }

            // Own fee statement balances
            StudentStatementResponse stmt = financeService.getStudentStatement(enrollment.getId());
            if (stmt.balances().isEmpty()) {
                ctx.append("  Fee Statement: No invoices issued for this term.\n");
            } else {
                for (CurrencyBalance b : stmt.balances()) {
                    ctx.append(String.format("  Fee Balance (%s): Invoiced=%s, VerifiedPaid=%s, Pending=%s, Outstanding=%s%n",
                            b.currency(), b.totalInvoiced(), b.totalVerifiedPaid(),
                            b.pendingVerificationAmount(), b.outstandingBalance()));
                }
            }
        }
    }

    private static boolean hasAnyRole(List<String> userRoles, Set<String> targetRoles) {
        for (String role : userRoles) {
            if (targetRoles.contains(role)) {
                return true;
            }
        }
        return false;
    }
}
