package com.friendshiphigh.marks;

import com.friendshiphigh.academics.AcademicYear;
import com.friendshiphigh.academics.AcademicYearRepository;
import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Subject;
import com.friendshiphigh.academics.SubjectRepository;
import com.friendshiphigh.academics.TeacherAllocationRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.attendance.AttendanceRecord;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.marks.dto.MarksDtos.AssessmentMarkBreakdown;
import com.friendshiphigh.marks.dto.MarksDtos.AssessmentResponse;
import com.friendshiphigh.marks.dto.MarksDtos.BulkMarksRequest;
import com.friendshiphigh.marks.dto.MarksDtos.BulkMarksResponse;
import com.friendshiphigh.marks.dto.MarksDtos.CreateAssessmentRequest;
import com.friendshiphigh.marks.dto.MarksDtos.ReopenAssessmentRequest;
import com.friendshiphigh.marks.dto.MarksDtos.StudentMarkEntryRequest;
import com.friendshiphigh.marks.dto.MarksDtos.StudentMarkResponse;
import com.friendshiphigh.marks.dto.MarksDtos.SubjectReportLine;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCardResponse;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCommentResponse;
import com.friendshiphigh.marks.dto.MarksDtos.UpdateTermReportCommentRequest;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MarksService {

    private static final BigDecimal HUNDRED = new BigDecimal("100.00");
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final Set<String> LEADERSHIP_OVERRIDE_ROLES = Set.of("HEAD", "DEPUTY_HEAD", "SENIOR_MASTER");
    private static final Set<String> TEACHER_SCOPE_OVERRIDE_ROLES = Set.of("HEAD", "DEPUTY_HEAD", "SENIOR_MASTER", "HOD");
    private static final Set<String> STAFF_ROLES = Set.of(
            "HEAD", "DEPUTY_HEAD", "SENIOR_MASTER", "SENIOR_WOMAN", "HOD", "TEACHER", "GOVERNMENT");

    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final TermReportCommentRepository termReportCommentRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final AcademicYearRepository academicYearRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    // ------------------------------------------------------------------ assessments

    @Transactional
    public AssessmentResponse createAssessment(CreateAssessmentRequest request) {
        AcademicYear academicYear = academicYearRepository.findById(request.academicYearId())
                .orElseThrow(() -> new ResourceNotFoundException("Academic year not found: " + request.academicYearId()));
        Term term = termRepository.findById(request.termId())
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + request.termId()));
        if (!term.getAcademicYear().getId().equals(academicYear.getId())) {
            throw new BadRequestException("Term " + term.getName() + " does not belong to academic year " + academicYear.getYearName());
        }
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));

        verifyTeacherScope(schoolClass.getId(), subject.getId(), academicYear.getId());

        BigDecimal currentWeight = assessmentRepository.sumWeightPercentageByTermIdAndSchoolClassIdAndSubjectId(
                term.getId(), schoolClass.getId(), subject.getId());
        BigDecimal projectedWeight = currentWeight.add(request.weightPercentage());
        if (projectedWeight.compareTo(HUNDRED) > 0) {
            throw new BadRequestException(
                    "Total assessment weight for " + subject.getName() + " in " + schoolClass.getDisplayName()
                            + " would be " + projectedWeight.setScale(2, RoundingMode.HALF_UP)
                            + "%, exceeding 100%");
        }

        User creator = resolveCurrentUser();
        Assessment assessment = Assessment.builder()
                .academicYear(academicYear)
                .term(term)
                .schoolClass(schoolClass)
                .subject(subject)
                .name(request.name().trim())
                .assessmentType(request.assessmentType())
                .maxScore(request.maxScore().setScale(2, RoundingMode.HALF_UP))
                .weightPercentage(request.weightPercentage().setScale(2, RoundingMode.HALF_UP))
                .status(AssessmentStatus.DRAFT)
                .createdBy(creator)
                .build();

        Assessment saved = assessmentRepository.save(assessment);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("termId", term.getId());
        details.put("classId", schoolClass.getId());
        details.put("subjectId", subject.getId());
        details.put("name", saved.getName());
        details.put("type", saved.getAssessmentType().name());
        details.put("maxScore", saved.getMaxScore());
        details.put("weightPercentage", saved.getWeightPercentage());
        auditService.log("ASSESSMENT_CREATED", "assessments", saved.getId().toString(), details);

        return toAssessmentResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<AssessmentResponse> listAssessments(
            Long termId, Long classId, Long subjectId, AssessmentStatus status) {
        List<Assessment> assessments;
        if (termId != null && classId != null && subjectId != null) {
            assessments = assessmentRepository.findByTermIdAndSchoolClassIdAndSubjectIdOrderByCreatedAtAsc(
                    termId, classId, subjectId);
        } else if (termId != null && classId != null && status != null) {
            assessments = assessmentRepository.findByTermIdAndSchoolClassIdAndStatusOrderBySubjectNameAscCreatedAtAsc(
                    termId, classId, status);
        } else if (termId != null && classId != null) {
            assessments = assessmentRepository.findByTermIdAndSchoolClassIdOrderBySubjectNameAscCreatedAtAsc(
                    termId, classId);
        } else if (termId != null && status != null) {
            assessments = assessmentRepository.findByTermIdAndStatusOrderByCreatedAtDesc(termId, status);
        } else if (termId != null) {
            assessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(termId);
        } else {
            assessments = assessmentRepository.findAllByOrderByCreatedAtDesc();
        }

        return assessments.stream()
                .filter(a -> status == null || a.getStatus() == status)
                .filter(a -> classId == null || a.getSchoolClass().getId().equals(classId))
                .filter(a -> subjectId == null || a.getSubject().getId().equals(subjectId))
                .map(this::toAssessmentResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public AssessmentResponse getAssessment(Long id) {
        return toAssessmentResponse(loadAssessment(id));
    }

    // ------------------------------------------------------------------ mark entry

    @Transactional
    public BulkMarksResponse saveBulkMarks(Long assessmentId, BulkMarksRequest request) {
        Assessment assessment = loadAssessment(assessmentId);

        if (assessment.getStatus() == AssessmentStatus.HOD_APPROVED
                || assessment.getStatus() == AssessmentStatus.PUBLISHED) {
            throw new ConflictException(
                    "Assessment is locked in status " + assessment.getStatus()
                            + ". It must be reopened by HOD, Senior Master, or Head before editing marks.");
        }

        verifyTeacherScope(
                assessment.getSchoolClass().getId(),
                assessment.getSubject().getId(),
                assessment.getAcademicYear().getId());

        Set<Long> seenEnrollments = new HashSet<>();
        for (StudentMarkEntryRequest entry : request.marks()) {
            if (!seenEnrollments.add(entry.enrollmentId())) {
                throw new BadRequestException("Duplicate enrollmentId in bulk marks request: " + entry.enrollmentId());
            }
            validateMarkEntry(entry, assessment.getMaxScore());
        }

        Map<Long, Enrollment> classEnrollments = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                        assessment.getTerm().getId(), assessment.getSchoolClass().getId())
                .stream()
                .collect(Collectors.toMap(Enrollment::getId, Function.identity()));

        for (Long enrollmentId : seenEnrollments) {
            if (!classEnrollments.containsKey(enrollmentId)) {
                throw new BadRequestException(
                        "Enrollment " + enrollmentId + " does not belong to class "
                                + assessment.getSchoolClass().getDisplayName() + " in " + assessment.getTerm().getName());
            }
        }

        Map<Long, StudentMark> existingByEnrollment = studentMarkRepository
                .findByAssessmentIdAndEnrollmentIdIn(assessment.getId(), seenEnrollments)
                .stream()
                .collect(Collectors.toMap(m -> m.getEnrollment().getId(), Function.identity()));

        User actor = resolveCurrentUser();
        List<StudentMark> toSave = new ArrayList<>(request.marks().size());
        int createdCount = 0;
        int updatedCount = 0;

        for (StudentMarkEntryRequest entry : request.marks()) {
            BigDecimal normalizedScore = entry.absent()
                    ? null
                    : entry.rawScore().setScale(2, RoundingMode.HALF_UP);
            String trimmedComment = trimToNull(entry.teacherComment());

            StudentMark existing = existingByEnrollment.get(entry.enrollmentId());
            if (existing != null) {
                existing.setRawScore(normalizedScore);
                existing.setAbsent(entry.absent());
                existing.setTeacherComment(trimmedComment);
                existing.setEnteredBy(actor);
                toSave.add(existing);
                updatedCount++;
            } else {
                StudentMark created = StudentMark.builder()
                        .assessment(assessment)
                        .enrollment(classEnrollments.get(entry.enrollmentId()))
                        .rawScore(normalizedScore)
                        .absent(entry.absent())
                        .teacherComment(trimmedComment)
                        .enteredBy(actor)
                        .build();
                toSave.add(created);
                createdCount++;
            }
        }

        List<StudentMark> saved = studentMarkRepository.saveAllAndFlush(toSave);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("assessmentId", assessment.getId());
        details.put("assessmentName", assessment.getName());
        details.put("createdCount", createdCount);
        details.put("updatedCount", updatedCount);
        auditService.log("MARKS_BULK_SAVED", "student_marks", assessment.getId().toString(), details);

        List<StudentMarkResponse> responses = saved.stream()
                .sorted(Comparator
                        .comparing((StudentMark m) -> m.getEnrollment().getStudent().getLastName(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(m -> m.getEnrollment().getStudent().getFirstName(), String.CASE_INSENSITIVE_ORDER))
                .map(m -> toMarkResponse(m, assessment.getMaxScore()))
                .toList();

        return new BulkMarksResponse(
                assessment.getId(),
                assessment.getName(),
                assessment.getStatus(),
                createdCount,
                updatedCount,
                responses
        );
    }

    @Transactional(readOnly = true)
    public List<StudentMarkResponse> getAssessmentMarks(Long assessmentId) {
        Assessment assessment = loadAssessment(assessmentId);
        return studentMarkRepository
                .findByAssessmentIdOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(assessmentId)
                .stream()
                .map(m -> toMarkResponse(m, assessment.getMaxScore()))
                .toList();
    }

    // ------------------------------------------------------------------ workflow transitions

    @Transactional
    public AssessmentResponse submitAssessment(Long assessmentId) {
        Assessment assessment = loadAssessment(assessmentId);
        verifyTeacherScope(
                assessment.getSchoolClass().getId(),
                assessment.getSubject().getId(),
                assessment.getAcademicYear().getId());

        if (assessment.getStatus() != AssessmentStatus.DRAFT) {
            throw new ConflictException("Only DRAFT assessments can be submitted (current status: " + assessment.getStatus() + ")");
        }
        if (studentMarkRepository.countByAssessmentId(assessmentId) == 0) {
            throw new BadRequestException("Cannot submit an assessment before recording at least one student mark");
        }

        assessment.setStatus(AssessmentStatus.SUBMITTED);
        Assessment saved = assessmentRepository.save(assessment);

        auditService.log(
                "ASSESSMENT_SUBMITTED",
                "assessments",
                saved.getId().toString(),
                Map.of("assessmentName", saved.getName(), "status", saved.getStatus().name())
        );
        return toAssessmentResponse(saved);
    }

    @Transactional
    public AssessmentResponse approveAssessment(Long assessmentId) {
        Assessment assessment = loadAssessment(assessmentId);

        if (assessment.getStatus() == AssessmentStatus.HOD_APPROVED
                || assessment.getStatus() == AssessmentStatus.PUBLISHED) {
            throw new ConflictException("Assessment is already " + assessment.getStatus());
        }
        if (assessment.getStatus() != AssessmentStatus.SUBMITTED) {
            throw new BadRequestException("Assessment must be SUBMITTED before HOD approval");
        }

        User approver = resolveCurrentUser();
        assessment.setStatus(AssessmentStatus.HOD_APPROVED);
        assessment.setApprovedBy(approver);
        assessment.setApprovedAt(OffsetDateTime.now());
        Assessment saved = assessmentRepository.save(assessment);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("assessmentName", saved.getName());
        details.put("approvedBy", approver.getFullName());
        details.put("status", saved.getStatus().name());
        auditService.log("ASSESSMENT_APPROVED", "assessments", saved.getId().toString(), details);

        return toAssessmentResponse(saved);
    }

    @Transactional
    public AssessmentResponse publishAssessment(Long assessmentId) {
        Assessment assessment = loadAssessment(assessmentId);

        if (assessment.getStatus() == AssessmentStatus.PUBLISHED) {
            throw new ConflictException("Assessment is already PUBLISHED");
        }
        if (assessment.getStatus() != AssessmentStatus.HOD_APPROVED) {
            throw new BadRequestException("Assessment must be HOD_APPROVED before publishing to report cards");
        }

        assessment.setStatus(AssessmentStatus.PUBLISHED);
        Assessment saved = assessmentRepository.save(assessment);

        auditService.log(
                "ASSESSMENT_PUBLISHED",
                "assessments",
                saved.getId().toString(),
                Map.of("assessmentName", saved.getName(), "status", saved.getStatus().name())
        );
        return toAssessmentResponse(saved);
    }

    @Transactional
    public AssessmentResponse reopenAssessment(Long assessmentId, ReopenAssessmentRequest request) {
        Assessment assessment = loadAssessment(assessmentId);
        if (assessment.getStatus() == AssessmentStatus.DRAFT) {
            throw new BadRequestException("Assessment is already in DRAFT status");
        }

        AssessmentStatus previousStatus = assessment.getStatus();
        assessment.setStatus(AssessmentStatus.DRAFT);
        assessment.setApprovedBy(null);
        assessment.setApprovedAt(null);
        Assessment saved = assessmentRepository.save(assessment);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("assessmentName", saved.getName());
        details.put("previousStatus", previousStatus.name());
        details.put("reason", request != null ? trimToNull(request.reason()) : null);
        auditService.log("ASSESSMENT_REOPENED", "assessments", saved.getId().toString(), details);

        return toAssessmentResponse(saved);
    }

    // ------------------------------------------------------------------ term report comments & report cards

    @Transactional
    public TermReportCommentResponse updateTermReportComment(
            Long enrollmentId, UpdateTermReportCommentRequest request) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));

        CustomUserDetails caller = resolveCurrentUserDetails();
        boolean isLeadership = hasAnyRole(caller, LEADERSHIP_OVERRIDE_ROLES);
        if (!isLeadership && (request.headComment() != null || request.published() != null)) {
            throw new AccessDeniedException("Only HEAD, DEPUTY_HEAD, or SENIOR_MASTER may update head comments or publish report cards");
        }

        TermReportComment comment = termReportCommentRepository.findByEnrollmentId(enrollmentId)
                .orElseGet(() -> TermReportComment.builder().enrollment(enrollment).build());

        if (request.formTeacherComment() != null) {
            comment.setFormTeacherComment(trimToNull(request.formTeacherComment()));
        }
        if (request.headComment() != null) {
            comment.setHeadComment(trimToNull(request.headComment()));
        }
        if (request.published() != null) {
            comment.setPublished(request.published());
        }

        TermReportComment saved = termReportCommentRepository.save(comment);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("enrollmentId", enrollmentId);
        details.put("published", saved.isPublished());
        auditService.log("TERM_REPORT_COMMENT_UPDATED", "term_report_comments", saved.getId().toString(), details);

        return new TermReportCommentResponse(
                saved.getId(),
                enrollmentId,
                saved.getFormTeacherComment(),
                saved.getHeadComment(),
                saved.isPublished(),
                saved.getUpdatedAt()
        );
    }

    @Transactional(readOnly = true)
    public TermReportCardResponse getTermReportCard(Long enrollmentId, boolean publishedOnlyParam) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));

        CustomUserDetails caller = resolveCurrentUserDetails();
        boolean portalOnly = !hasAnyRole(caller, STAFF_ROLES);
        boolean publishedOnly = portalOnly || publishedOnlyParam;

        TermReportComment comment = termReportCommentRepository.findByEnrollmentId(enrollmentId).orElse(null);

        List<Assessment> classAssessments = publishedOnly
                ? assessmentRepository.findByTermIdAndSchoolClassIdAndStatusOrderBySubjectNameAscCreatedAtAsc(
                        enrollment.getTerm().getId(), enrollment.getSchoolClass().getId(), AssessmentStatus.PUBLISHED)
                : assessmentRepository.findByTermIdAndSchoolClassIdOrderBySubjectNameAscCreatedAtAsc(
                        enrollment.getTerm().getId(), enrollment.getSchoolClass().getId());

        boolean isReportPublished = (comment != null && comment.isPublished())
                || (comment == null && classAssessments.stream().anyMatch(a -> a.getStatus() == AssessmentStatus.PUBLISHED));

        if (portalOnly && !isReportPublished) {
            throw new AccessDeniedException("This term report card has not been published yet");
        }

        // Group assessments by subject (preserving subject name order)
        Map<Long, List<Assessment>> assessmentsBySubject = new LinkedHashMap<>();
        for (Assessment assessment : classAssessments) {
            assessmentsBySubject
                    .computeIfAbsent(assessment.getSubject().getId(), k -> new ArrayList<>())
                    .add(assessment);
        }

        // Batch-load all classmates and all marks for these assessments to compute class ranking
        List<Enrollment> classEnrollments = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                        enrollment.getTerm().getId(), enrollment.getSchoolClass().getId());

        Map<Long, Map<Long, StudentMark>> marksByEnrollmentAndAssessment = new HashMap<>();
        if (!classAssessments.isEmpty()) {
            List<Long> assessmentIds = classAssessments.stream().map(Assessment::getId).toList();
            for (StudentMark mark : studentMarkRepository.findByAssessmentIdIn(assessmentIds)) {
                marksByEnrollmentAndAssessment
                        .computeIfAbsent(mark.getEnrollment().getId(), k -> new HashMap<>())
                        .put(mark.getAssessment().getId(), mark);
            }
        }

        // Compute subject report lines for the requested enrollment
        Map<Long, StudentMark> studentMarks = marksByEnrollmentAndAssessment.getOrDefault(enrollmentId, Map.of());
        List<SubjectReportLine> subjectLines = buildSubjectReportLines(assessmentsBySubject, studentMarks);
        BigDecimal overallAverage = computeOverallAverage(subjectLines);
        String overallGrade = overallAverage != null ? assignZimsecGrade(overallAverage) : null;

        // Compute class position (standard competition ranking: 1, 2, 2, 4...)
        Integer classPosition = computeClassPosition(
                enrollmentId, classEnrollments, assessmentsBySubject, marksByEnrollmentAndAssessment);

        // Combine with term attendance totals
        List<AttendanceRecord> attendanceRecords = attendanceRecordRepository
                .findByEnrollmentIdOrderByAttendanceDateDesc(enrollmentId);
        long daysTotal = attendanceRecords.size();
        long daysPresent = attendanceRecords.stream().filter(r -> r.getStatus() == AttendanceStatus.PRESENT).count();
        long daysAbsent = attendanceRecords.stream().filter(r -> r.getStatus() == AttendanceStatus.ABSENT).count();
        long daysLate = attendanceRecords.stream().filter(r -> r.getStatus() == AttendanceStatus.LATE).count();
        long daysExcused = attendanceRecords.stream().filter(r -> r.getStatus() == AttendanceStatus.EXCUSED).count();

        Student student = enrollment.getStudent();
        return new TermReportCardResponse(
                enrollment.getId(),
                student.getId(),
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                enrollment.getAcademicYear().getId(),
                enrollment.getAcademicYear().getYearName(),
                enrollment.getTerm().getId(),
                enrollment.getTerm().getName(),
                enrollment.getSchoolClass().getId(),
                enrollment.getSchoolClass().getDisplayName(),
                isReportPublished,
                classPosition,
                classEnrollments.size(),
                overallAverage,
                overallGrade,
                daysPresent,
                daysAbsent,
                daysLate,
                daysExcused,
                daysTotal,
                comment != null ? comment.getFormTeacherComment() : null,
                comment != null ? comment.getHeadComment() : null,
                subjectLines
        );
    }

    // ------------------------------------------------------------------ calculations & grading

    private List<SubjectReportLine> buildSubjectReportLines(
            Map<Long, List<Assessment>> assessmentsBySubject,
            Map<Long, StudentMark> studentMarks) {
        List<SubjectReportLine> lines = new ArrayList<>();

        for (List<Assessment> subjectAssessments : assessmentsBySubject.values()) {
            Subject subject = subjectAssessments.get(0).getSubject();
            BigDecimal weightedTotal = BigDecimal.ZERO;
            BigDecimal totalWeightAssessed = BigDecimal.ZERO;
            boolean hasAnyRecordedScore = false;
            List<AssessmentMarkBreakdown> breakdowns = new ArrayList<>();

            for (Assessment assessment : subjectAssessments) {
                StudentMark mark = studentMarks.get(assessment.getId());
                BigDecimal rawScore = mark != null ? mark.getRawScore() : null;
                boolean absent = mark != null && mark.isAbsent();
                String teacherComment = mark != null ? mark.getTeacherComment() : null;

                BigDecimal contribution = ZERO;
                if (mark != null && !absent && rawScore != null) {
                    contribution = rawScore
                            .divide(assessment.getMaxScore(), 6, RoundingMode.HALF_UP)
                            .multiply(assessment.getWeightPercentage());
                    weightedTotal = weightedTotal.add(contribution);
                    totalWeightAssessed = totalWeightAssessed.add(assessment.getWeightPercentage());
                    hasAnyRecordedScore = true;
                }

                breakdowns.add(new AssessmentMarkBreakdown(
                        assessment.getId(),
                        assessment.getName(),
                        assessment.getAssessmentType(),
                        rawScore,
                        assessment.getMaxScore(),
                        assessment.getWeightPercentage(),
                        contribution.setScale(2, RoundingMode.HALF_UP),
                        absent,
                        teacherComment
                ));
            }

            BigDecimal finalWeightedPct = hasAnyRecordedScore
                    ? weightedTotal.setScale(2, RoundingMode.HALF_UP)
                    : ZERO;
            String grade = hasAnyRecordedScore ? assignZimsecGrade(finalWeightedPct) : "U";

            lines.add(new SubjectReportLine(
                    subject.getId(),
                    subject.getCode(),
                    subject.getName(),
                    finalWeightedPct,
                    totalWeightAssessed.setScale(2, RoundingMode.HALF_UP),
                    grade,
                    gradeDescriptor(grade),
                    breakdowns
            ));
        }

        return lines;
    }

    private BigDecimal computeOverallAverage(List<SubjectReportLine> lines) {
        List<SubjectReportLine> graded = lines.stream()
                .filter(l -> l.totalWeightAssessed().compareTo(BigDecimal.ZERO) > 0)
                .toList();
        if (graded.isEmpty()) {
            return null;
        }
        BigDecimal sum = graded.stream()
                .map(SubjectReportLine::weightedPercentage)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return sum.divide(BigDecimal.valueOf(graded.size()), 2, RoundingMode.HALF_UP);
    }

    private Integer computeClassPosition(
            Long targetEnrollmentId,
            List<Enrollment> classEnrollments,
            Map<Long, List<Assessment>> assessmentsBySubject,
            Map<Long, Map<Long, StudentMark>> marksByEnrollmentAndAssessment) {
        if (assessmentsBySubject.isEmpty()) {
            return null;
        }

        record RankedStudent(Long enrollmentId, BigDecimal average) {
        }

        List<RankedStudent> averages = new ArrayList<>();
        for (Enrollment e : classEnrollments) {
            Map<Long, StudentMark> eMarks = marksByEnrollmentAndAssessment.getOrDefault(e.getId(), Map.of());
            BigDecimal avg = computeOverallAverage(buildSubjectReportLines(assessmentsBySubject, eMarks));
            if (avg != null) {
                averages.add(new RankedStudent(e.getId(), avg));
            }
        }

        averages.sort(Comparator.comparing(RankedStudent::average).reversed());

        int currentRank = 0;
        BigDecimal previousAvg = null;
        for (int i = 0; i < averages.size(); i++) {
            RankedStudent entry = averages.get(i);
            if (previousAvg == null || entry.average().compareTo(previousAvg) != 0) {
                currentRank = i + 1;
                previousAvg = entry.average();
            }
            if (entry.enrollmentId().equals(targetEnrollmentId)) {
                return currentRank;
            }
        }
        return null;
    }

    /** Standard ZIMSEC O-Level / secondary grading scale. */
    public static String assignZimsecGrade(BigDecimal percentage) {
        if (percentage.compareTo(new BigDecimal("70")) >= 0) {
            return "A";
        }
        if (percentage.compareTo(new BigDecimal("60")) >= 0) {
            return "B";
        }
        if (percentage.compareTo(new BigDecimal("50")) >= 0) {
            return "C";
        }
        if (percentage.compareTo(new BigDecimal("40")) >= 0) {
            return "D";
        }
        if (percentage.compareTo(new BigDecimal("30")) >= 0) {
            return "E";
        }
        return "U";
    }

    private static String gradeDescriptor(String grade) {
        return switch (grade) {
            case "A" -> "Distinction";
            case "B" -> "Merit";
            case "C" -> "Credit";
            case "D" -> "Satisfactory";
            case "E" -> "Marginal";
            default -> "Ungraded";
        };
    }

    // ------------------------------------------------------------------ validation & scoping helpers

    private void validateMarkEntry(StudentMarkEntryRequest entry, BigDecimal maxScore) {
        if (entry.absent()) {
            if (entry.rawScore() != null) {
                throw new BadRequestException(
                        "rawScore must be null when student is marked absent (enrollmentId=" + entry.enrollmentId() + ")");
            }
            return;
        }
        if (entry.rawScore() == null) {
            throw new BadRequestException(
                    "rawScore is required when student is not absent (enrollmentId=" + entry.enrollmentId() + ")");
        }
        if (entry.rawScore().compareTo(BigDecimal.ZERO) < 0) {
            throw new BadRequestException(
                    "rawScore cannot be negative (enrollmentId=" + entry.enrollmentId() + ")");
        }
        if (entry.rawScore().compareTo(maxScore) > 0) {
            throw new BadRequestException(
                    "rawScore (" + entry.rawScore() + ") cannot exceed assessment maxScore (" + maxScore
                            + ") for enrollmentId=" + entry.enrollmentId());
        }
    }

    /**
     * Scoped permission rule: if the caller has role TEACHER (and not HOD / SENIOR_MASTER / DEPUTY_HEAD / HEAD),
     * verify they have an active TeacherProfile and a TeacherAllocation for this class, subject, and academic year.
     */
    private void verifyTeacherScope(Long classId, Long subjectId, Long academicYearId) {
        CustomUserDetails caller = resolveCurrentUserDetails();
        if (hasAnyRole(caller, TEACHER_SCOPE_OVERRIDE_ROLES)) {
            return;
        }
        if (caller.getRoles().contains("TEACHER")) {
            TeacherProfile profile = teacherProfileRepository.findByUserId(caller.getId())
                    .filter(TeacherProfile::isActive)
                    .orElseThrow(() -> new AccessDeniedException(
                            "Active teacher profile is required to manage assessments and marks"));

            boolean allocated = teacherAllocationRepository
                    .existsByTeacherIdAndSchoolClassIdAndSubjectIdAndAcademicYearId(
                            profile.getId(), classId, subjectId, academicYearId);
            if (!allocated) {
                throw new AccessDeniedException(
                        "You are not allocated to teach this class and subject for the selected academic year");
            }
        }
    }

    private Assessment loadAssessment(Long id) {
        return assessmentRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Assessment not found: " + id));
    }

    private AssessmentResponse toAssessmentResponse(Assessment a) {
        return new AssessmentResponse(
                a.getId(),
                a.getAcademicYear().getId(),
                a.getAcademicYear().getYearName(),
                a.getTerm().getId(),
                a.getTerm().getName(),
                a.getSchoolClass().getId(),
                a.getSchoolClass().getDisplayName(),
                a.getSubject().getId(),
                a.getSubject().getCode(),
                a.getSubject().getName(),
                a.getName(),
                a.getAssessmentType(),
                a.getMaxScore(),
                a.getWeightPercentage(),
                a.getStatus(),
                a.getCreatedBy().getId(),
                a.getCreatedBy().getFullName(),
                a.getApprovedBy() != null ? a.getApprovedBy().getId() : null,
                a.getApprovedBy() != null ? a.getApprovedBy().getFullName() : null,
                a.getApprovedAt(),
                a.getCreatedAt()
        );
    }

    private StudentMarkResponse toMarkResponse(StudentMark m, BigDecimal maxScore) {
        Student student = m.getEnrollment().getStudent();
        BigDecimal percentage = (!m.isAbsent() && m.getRawScore() != null)
                ? m.getRawScore().multiply(HUNDRED).divide(maxScore, 2, RoundingMode.HALF_UP)
                : null;
        return new StudentMarkResponse(
                m.getId(),
                m.getAssessment().getId(),
                m.getEnrollment().getId(),
                student.getId(),
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                m.getRawScore(),
                m.isAbsent(),
                percentage,
                m.getTeacherComment(),
                m.getEnteredBy().getId(),
                m.getEnteredBy().getFullName(),
                m.getUpdatedAt()
        );
    }

    private CustomUserDetails resolveCurrentUserDetails() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails userDetails)) {
            throw new AccessDeniedException("Authenticated user is required");
        }
        return userDetails;
    }

    private User resolveCurrentUser() {
        CustomUserDetails details = resolveCurrentUserDetails();
        return userRepository.findById(details.getId())
                .orElseThrow(() -> new AccessDeniedException("Authenticated user not found"));
    }

    private static boolean hasAnyRole(CustomUserDetails user, Set<String> roles) {
        for (String role : user.getRoles()) {
            if (roles.contains(role)) {
                return true;
            }
        }
        return false;
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
