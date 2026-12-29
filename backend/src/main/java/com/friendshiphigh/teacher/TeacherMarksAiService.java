package com.friendshiphigh.teacher;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Subject;
import com.friendshiphigh.academics.SubjectRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.ai.GeminiClientService;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.seniormaster.ExerciseTarget;
import com.friendshiphigh.seniormaster.ExerciseTargetRepository;
import com.friendshiphigh.seniormaster.TimetableSlotRepository;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentRepository;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AnalyzeClassRequest;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AnalyzeClassResponse;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AnalyzeEntryItem;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AtRiskLearnerItem;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.DraftCommentRequest;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.DraftCommentResponse;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.OcrMatchedRow;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.OcrScanResponse;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class TeacherMarksAiService {

    private static final String OCR_SYSTEM_PROMPT = """
            You are an OCR extraction assistant for Friendship High School mark sheets.
            Extract every student row from the uploaded mark-sheet image into strict JSON:
            {
              "rows": [
                { "studentName": "Full Name", "score": 78, "absent": false }
              ]
            }
            Rules:
            - If a learner is marked ABS, AB, Absent, or has a dash instead of a score, set "absent": true and "score": null.
            - Never invent scores or names that are not visible on the sheet.
            - Return ONLY valid JSON.
            """;

    private static final String COMMENT_SYSTEM_PROMPT = """
            You are a Zimbabwean secondary school teacher writing a concise, professional report card comment.
            Rules:
            - Write 1 to 2 sentences (max 35 words).
            - Be encouraging, constructive, and grounded strictly in the provided mark, attendance, and exercise completion stats.
            - Do not invent any grades, topics, or personal facts not given.
            - Output ONLY the comment text with no quotes or markdown.
            """;

    private static final String ANALYZE_SYSTEM_PROMPT = """
            You are an academic advisor for Friendship High School teachers.
            Given class assessment stats, pass rate, at-risk learners (<50%), and exercise progress vs Senior Master targets,
            provide 2 to 3 concise, practical sentences of actionable takeaways for the teacher.
            Output plain text only without markdown headers.
            """;

    private final GeminiClientService geminiClientService;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final StudentRepository studentRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final ExerciseTargetRepository exerciseTargetRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final UserRepository userRepository;

    // ------------------------------------------------------------------ 1. OCR Scan (Draft only, NEVER auto-saves)

    @Transactional(readOnly = true)
    public OcrScanResponse scanMarkSheet(Long classId, MultipartFile file, Long actorUserId) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please upload a mark-sheet image.");
        }
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireAssignedToClass(actorUserId, term.getId(), classId);

        SchoolClass schoolClass = schoolClassRepository.findById(classId)
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + classId));

        List<Enrollment> roster = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(term.getId(), classId)
                .stream()
                .filter(e -> e.getStudent() != null && "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                .toList();

        if (!geminiClientService.isConfigured()) {
            return new OcrScanResponse(
                    classId,
                    schoolClass.getDisplayName(),
                    0,
                    0,
                    false,
                    "GEMINI_API_KEY is not configured on the server. Configure it in backend/.env to enable Vision OCR scanning.",
                    List.of()
            );
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded image.");
        }
        String mimeType = file.getContentType() != null && !file.getContentType().isBlank()
                ? file.getContentType()
                : "image/jpeg";

        StringBuilder rosterHint = new StringBuilder("Class: ").append(schoolClass.getDisplayName()).append("\nRoster:\n");
        for (Enrollment e : roster) {
            rosterHint.append("- ")
                    .append(e.getStudent().getFirstName())
                    .append(' ')
                    .append(e.getStudent().getLastName())
                    .append('\n');
        }

        JsonNode json = geminiClientService.generateJsonFromImage(
                OCR_SYSTEM_PROMPT,
                rosterHint.toString(),
                bytes,
                mimeType
        );

        JsonNode rowsNode = json.path("rows");
        List<OcrMatchedRow> matchedRows = new ArrayList<>();
        Set<Long> usedEnrollmentIds = new HashSet<>();
        int matchedCount = 0;

        if (rowsNode.isArray()) {
            for (JsonNode row : rowsNode) {
                String extractedName = row.path("studentName").asText("").trim();
                boolean absent = row.path("absent").asBoolean(false);
                BigDecimal score = null;
                JsonNode scoreNode = row.get("score");
                if (!absent && scoreNode != null && !scoreNode.isNull() && scoreNode.isNumber()) {
                    score = scoreNode.decimalValue();
                }

                Enrollment best = fuzzyMatchStudent(extractedName, roster, usedEnrollmentIds);
                if (best != null) {
                    usedEnrollmentIds.add(best.getId());
                    matchedCount++;
                    matchedRows.add(new OcrMatchedRow(
                            best.getId(),
                            extractedName,
                            best.getStudent().getFirstName() + " " + best.getStudent().getLastName(),
                            score,
                            absent,
                            true
                    ));
                } else {
                    matchedRows.add(new OcrMatchedRow(
                            null,
                            extractedName,
                            null,
                            score,
                            absent,
                            false
                    ));
                }
            }
        }

        return new OcrScanResponse(
                classId,
                schoolClass.getDisplayName(),
                matchedRows.size(),
                matchedCount,
                true,
                "Extracted " + matchedRows.size() + " rows (" + matchedCount
                        + " matched to " + schoolClass.getDisplayName() + "). Review before saving.",
                matchedRows
        );
    }

    // ------------------------------------------------------------------ 2. Draft Student Comment

    @Transactional(readOnly = true)
    public DraftCommentResponse draftStudentComment(DraftCommentRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireAssignedToClass(actorUserId, term.getId(), request.classId());

        Student student = studentRepository.findById(request.studentId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + request.studentId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));

        String studentName = student.getFirstName() + " " + student.getLastName();
        BigDecimal maxScore = request.maxScore() != null && request.maxScore().compareTo(BigDecimal.ZERO) > 0
                ? request.maxScore()
                : BigDecimal.valueOf(100);
        Integer markPct = request.score() != null
                ? (int) Math.min(100, Math.round(request.score().doubleValue() * 100.0 / maxScore.doubleValue()))
                : null;

        int attendancePct = request.attendancePct() != null ? request.attendancePct() : 100;
        if (request.attendancePct() == null) {
            Optional<Enrollment> enr = enrollmentRepository.findByStudentIdAndTermId(student.getId(), term.getId());
            if (enr.isPresent()) {
                long totalDays = attendanceRecordRepository.countByEnrollmentId(enr.get().getId());
                long presentDays = attendanceRecordRepository.countByEnrollmentIdAndStatusIn(
                        enr.get().getId(), List.of(AttendanceStatus.PRESENT, AttendanceStatus.LATE));
                attendancePct = totalDays > 0 ? (int) Math.round((presentDays * 100.0) / totalDays) : 100;
            }
        }

        int exTarget = request.exercisesTarget() != null
                ? request.exercisesTarget()
                : exerciseTargetRepository
                        .findByTermIdAndSchoolClassIdAndSubjectId(term.getId(), request.classId(), request.subjectId())
                        .map(ExerciseTarget::getWeeklyTarget)
                        .orElse(3);
        int exLogged = request.exercisesLogged() != null
                ? request.exercisesLogged()
                : countWeeklyExercises(term.getId(), request.classId(), request.subjectId());

        if (geminiClientService.isConfigured()) {
            try {
                String prompt = String.format(
                        "Student: %s\nSubject: %s\nScore: %s\nAttendance: %d%%\nWeekly Exercises Completed: %d of %d target",
                        studentName,
                        subject.getName(),
                        markPct != null ? (markPct + "%") : "Not yet scored",
                        attendancePct,
                        exLogged,
                        exTarget
                );
                String aiText = geminiClientService.generateText(COMMENT_SYSTEM_PROMPT, prompt);
                return new DraftCommentResponse(studentName, subject.getName(), aiText, true);
            } catch (Exception ignored) {
                // Fall back to deterministic comment below
            }
        }

        String fallback = buildDeterministicComment(student.getFirstName(), subject.getName(), markPct, attendancePct, exLogged, exTarget);
        return new DraftCommentResponse(studentName, subject.getName(), fallback, false);
    }

    // ------------------------------------------------------------------ 3. Analyze Class

    @Transactional(readOnly = true)
    public AnalyzeClassResponse analyzeClass(AnalyzeClassRequest request, Long actorUserId) {
        Term term = resolveCurrentTerm()
                .orElseThrow(() -> new BadRequestException("No active academic term configured"));
        requireAssignedToClass(actorUserId, term.getId(), request.classId());

        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));

        BigDecimal maxScore = request.maxScore() != null && request.maxScore().compareTo(BigDecimal.ZERO) > 0
                ? request.maxScore()
                : BigDecimal.valueOf(100);

        List<AtRiskLearnerItem> atRisk = new ArrayList<>();
        int gradedCount = 0;
        int passCount = 0;
        double sumPct = 0.0;

        if (request.entries() != null && !request.entries().isEmpty()) {
            for (AnalyzeEntryItem entry : request.entries()) {
                if (entry.absent() || entry.score() == null) continue;
                int pct = (int) Math.min(100, Math.round(entry.score().doubleValue() * 100.0 / maxScore.doubleValue()));
                gradedCount++;
                sumPct += pct;
                if (pct >= 50) {
                    passCount++;
                } else {
                    atRisk.add(new AtRiskLearnerItem(
                            entry.studentName() != null ? entry.studentName() : "Student",
                            pct
                    ));
                }
            }
        } else {
            // Fall back to persisted marks for this term + class + subject
            List<Assessment> assessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId()).stream()
                    .filter(a -> a.getSchoolClass().getId().equals(request.classId())
                            && a.getSubject().getId().equals(request.subjectId()))
                    .toList();
            if (!assessments.isEmpty()) {
                Assessment latest = assessments.get(0);
                BigDecimal latestMax = latest.getMaxScore() != null && latest.getMaxScore().compareTo(BigDecimal.ZERO) > 0
                        ? latest.getMaxScore()
                        : BigDecimal.valueOf(100);
                for (StudentMark sm : studentMarkRepository
                        .findByAssessmentIdOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(latest.getId())) {
                    if (sm.isAbsent() || sm.getRawScore() == null) continue;
                    int pct = sm.getRawScore().multiply(BigDecimal.valueOf(100))
                            .divide(latestMax, 0, RoundingMode.HALF_UP).intValue();
                    gradedCount++;
                    sumPct += pct;
                    if (pct >= 50) {
                        passCount++;
                    } else {
                        String name = sm.getEnrollment().getStudent().getFirstName() + " "
                                + sm.getEnrollment().getStudent().getLastName();
                        atRisk.add(new AtRiskLearnerItem(name, pct));
                    }
                }
            }
        }

        atRisk.sort(Comparator.comparingInt(AtRiskLearnerItem::scorePct));

        int passRatePct = gradedCount > 0 ? (int) Math.round((passCount * 100.0) / gradedCount) : 0;
        int averagePct = gradedCount > 0 ? (int) Math.round(sumPct / gradedCount) : 0;

        int exTarget = exerciseTargetRepository
                .findByTermIdAndSchoolClassIdAndSubjectId(term.getId(), request.classId(), request.subjectId())
                .map(ExerciseTarget::getWeeklyTarget)
                .orElse(3);
        int exLogged = countWeeklyExercises(term.getId(), request.classId(), request.subjectId());
        String exerciseGapNote = exLogged >= exTarget
                ? "Weekly exercise target met (" + exLogged + "/" + exTarget + ")."
                : "Behind Senior Master weekly target by " + (exTarget - exLogged)
                        + " exercise(s) (" + exLogged + "/" + exTarget + " logged).";

        boolean aiPowered = false;
        String summary;
        if (geminiClientService.isConfigured() && gradedCount > 0) {
            try {
                String prompt = String.format(
                        "Class: %s | Subject: %s | Assessment: %s\nGraded: %d | Pass rate (>=50%%): %d%% | Average: %d%%\nBelow 50%% count: %d\nExercise status: %s",
                        schoolClass.getDisplayName(),
                        subject.getName(),
                        request.assessmentName() != null ? request.assessmentName() : "Current Assessment",
                        gradedCount,
                        passRatePct,
                        averagePct,
                        atRisk.size(),
                        exerciseGapNote
                );
                summary = geminiClientService.generateText(ANALYZE_SYSTEM_PROMPT, prompt);
                aiPowered = true;
            } catch (Exception ignored) {
                summary = buildDeterministicAnalysis(schoolClass.getDisplayName(), subject.getName(), gradedCount, passRatePct, averagePct, atRisk.size(), exerciseGapNote);
            }
        } else {
            summary = buildDeterministicAnalysis(schoolClass.getDisplayName(), subject.getName(), gradedCount, passRatePct, averagePct, atRisk.size(), exerciseGapNote);
        }

        return new AnalyzeClassResponse(
                schoolClass.getDisplayName(),
                subject.getName(),
                gradedCount,
                passRatePct,
                averagePct,
                atRisk,
                exLogged,
                exTarget,
                exerciseGapNote,
                summary,
                aiPowered
        );
    }

    // ------------------------------------------------------------------ Helpers

    private void requireAssignedToClass(Long actorUserId, Long termId, Long classId) {
        User actor = userRepository.findWithRolesById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));
        boolean isLeadership = actor.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> "HEAD".equalsIgnoreCase(r)
                        || "DEPUTY_HEAD".equalsIgnoreCase(r)
                        || "SENIOR_MASTER".equalsIgnoreCase(r)
                        || "SENIOR_WOMAN".equalsIgnoreCase(r));
        if (isLeadership) return;

        boolean assigned = timetableSlotRepository
                .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(termId, actorUserId)
                .stream()
                .anyMatch(s -> s.getSchoolClass().getId().equals(classId));
        if (!assigned) {
            throw new AccessDeniedException("You can only use AI marks tools on your assigned classes.");
        }
    }

    private int countWeeklyExercises(Long termId, Long classId, Long subjectId) {
        OffsetDateTime cutoff = OffsetDateTime.now().minusDays(7);
        return (int) assessmentRepository.findByTermIdOrderByCreatedAtDesc(termId).stream()
                .filter(a -> a.getAssessmentType() != AssessmentType.END_OF_TERM_PAPER)
                .filter(a -> a.getSchoolClass().getId().equals(classId) && a.getSubject().getId().equals(subjectId))
                .filter(a -> a.getCreatedAt() == null || !a.getCreatedAt().isBefore(cutoff))
                .count();
    }

    private Optional<Term> resolveCurrentTerm() {
        return termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
    }

    private static Enrollment fuzzyMatchStudent(String extracted, List<Enrollment> roster, Set<Long> used) {
        if (extracted == null || extracted.isBlank()) return null;
        String normTarget = normalizeName(extracted);
        Enrollment best = null;
        double bestScore = 0.0;

        for (Enrollment e : roster) {
            if (used.contains(e.getId())) continue;
            String full = normalizeName(e.getStudent().getFirstName() + " " + e.getStudent().getLastName());
            String rev = normalizeName(e.getStudent().getLastName() + " " + e.getStudent().getFirstName());
            double score = Math.max(similarity(normTarget, full), similarity(normTarget, rev));
            if (score > bestScore) {
                bestScore = score;
                best = e;
            }
        }
        return bestScore >= 0.55 ? best : null;
    }

    private static String normalizeName(String raw) {
        return raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    private static double similarity(String a, String b) {
        if (a.equals(b)) return 1.0;
        if (a.isEmpty() || b.isEmpty()) return 0.0;
        int dist = levenshtein(a, b);
        return 1.0 - ((double) dist / Math.max(a.length(), b.length()));
    }

    private static int levenshtein(String a, String b) {
        int[] prev = new int[b.length() + 1];
        int[] curr = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            curr[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            int[] tmp = prev;
            prev = curr;
            curr = tmp;
        }
        return prev[b.length()];
    }

    private static String buildDeterministicComment(
            String firstName, String subjectName, Integer markPct, int attendancePct, int exLogged, int exTarget) {
        if (markPct != null && markPct >= 75) {
            return firstName + " demonstrates strong mastery in " + subjectName + " (" + markPct
                    + "%) with " + attendancePct + "% attendance. Keep up this consistent standard.";
        }
        if (markPct != null && markPct >= 50) {
            return firstName + " shows steady progress in " + subjectName + " (" + markPct
                    + "%). Completing all practice exercises (" + exLogged + "/" + exTarget
                    + " this week) will push performance even higher.";
        }
        if (markPct != null) {
            return firstName + " needs closer support in " + subjectName + " (" + markPct
                    + "%). Focused revision and consistent exercise completion are strongly encouraged.";
        }
        return firstName + " maintains " + attendancePct + "% attendance in " + subjectName
                + " and should keep completing weekly exercises (" + exLogged + "/" + exTarget + ").";
    }

    private static String buildDeterministicAnalysis(
            String className, String subjectName, int gradedCount, int passRatePct, int averagePct,
            int belowFiftyCount, String exerciseGapNote) {
        if (gradedCount == 0) {
            return "Enter at least one student score for " + className + " " + subjectName
                    + " to calculate pass rate and at-risk insights. " + exerciseGapNote;
        }
        return className + " " + subjectName + " achieved a " + passRatePct + "% pass rate ("
                + averagePct + "% average) across " + gradedCount + " learners, with " + belowFiftyCount
                + " learner(s) below 50% needing remedial follow-up. " + exerciseGapNote;
    }
}
