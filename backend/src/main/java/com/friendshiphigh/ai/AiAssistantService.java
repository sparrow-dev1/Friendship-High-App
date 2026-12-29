package com.friendshiphigh.ai;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.TeacherAllocationRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.ai.RoleScopedContextBuilder.ScopedContext;
import com.friendshiphigh.ai.dto.AiDtos.ChatResponse;
import com.friendshiphigh.ai.dto.AiDtos.DepositSlipOcrResponse;
import com.friendshiphigh.ai.dto.AiDtos.DraftReportCommentResponse;
import com.friendshiphigh.ai.dto.AiDtos.EnrolmentFormOcrResponse;
import com.friendshiphigh.ai.dto.AiDtos.MarkSheetOcrResponse;
import com.friendshiphigh.ai.dto.AiDtos.MarkSheetRowDraft;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.head.DocxLetterGenerator;
import com.friendshiphigh.head.HeadFolder;
import com.friendshiphigh.head.HeadService;
import com.friendshiphigh.head.dto.HeadDtos.HeadDocumentResponse;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.MarksService;
import com.friendshiphigh.marks.dto.MarksDtos.AssessmentMarkBreakdown;
import com.friendshiphigh.marks.dto.MarksDtos.SubjectReportLine;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCardResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.students.Student;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AiAssistantService {

    private static final long MAX_UPLOAD_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf");
    private static final Set<String> TEACHER_SCOPE_OVERRIDE_ROLES = Set.of(
            "HEAD", "DEPUTY_HEAD", "SENIOR_MASTER", "HOD");

    private static final String CHAT_SYSTEM_PROMPT = """
            You are the official AI assistant for Friendship High School (Zimbabwe).
            Rules you MUST obey:
            1. Answer concisely and accurately using ONLY the live school records provided in the context.
            2. NEVER invent, estimate, or hallucinate figures, student names, grades, or financial balances.
            3. If the requested information is not present in the provided context or is outside the user's role scope, state that clearly and politely.
            4. Keep USD and ZiG figures strictly separate — never convert or combine them.
            """;

    private static final String DEPOSIT_SLIP_SYSTEM_PROMPT = """
            You are an OCR extraction engine for Friendship High School's Accounts Office in Zimbabwe.
            Extract bank deposit slip, ZIPIT, EcoCash, or POS receipt fields into a single JSON object.
            Return ONLY valid JSON with these exact keys (use null for any field not clearly visible):
            {
              "amount": number or null,
              "currency": "USD" or "ZiG" or null,
              "paymentMethod": "BANK_DEPOSIT" or "ZIPIT" or "ECOCASH" or "POS_SWIPE" or null,
              "bankName": string or null,
              "bankReference": string or null,
              "depositDate": "YYYY-MM-DD" or null,
              "studentNameHint": string or null,
              "admissionNumberHint": string or null,
              "notes": string or null
            }
            Do not guess unreadable values; set them to null and explain any ambiguity in "notes".
            """;

    private static final String MARK_SHEET_SYSTEM_PROMPT = """
            You are an OCR extraction engine for Friendship High School handwritten or printed mark sheets.
            Extract every student score row into a JSON object with a single "rows" array.
            Return ONLY valid JSON with this exact structure:
            {
              "rows": [
                {
                  "admissionNumber": string or null,
                  "studentName": string or null,
                  "rawScore": number or null,
                  "isAbsent": boolean,
                  "confidence": number between 0.0 and 1.0
                }
              ]
            }
            Rules:
            - If a student is marked ABS, AB, Absent, or has a dash indicating absence, set "isAbsent": true and "rawScore": null.
            - Do not fabricate scores; if a score is illegible, set "rawScore": null and lower "confidence".
            """;

    private static final String ENROLMENT_FORM_SYSTEM_PROMPT = """
            You are an OCR extraction engine for Friendship High School's Reception & Admissions Office in Zimbabwe.
            Extract student enrolment/registration form fields into a single JSON object.
            Return ONLY valid JSON with these exact keys (use null for any field not clearly visible):
            {
              "firstName": string or null,
              "lastName": string or null,
              "dateOfBirth": "YYYY-MM-DD" or null,
              "gender": "MALE" or "FEMALE" or null,
              "address": string or null,
              "guardianFirstName": string or null,
              "guardianLastName": string or null,
              "guardianPhonePrimary": string or null,
              "guardianRelationship": "MOTHER" or "FATHER" or "GUARDIAN" or string or null,
              "previousSchool": string or null,
              "streamHint": string or null,
              "notes": string or null
            }
            Do not guess or invent unreadable values; set them to null and mention any ambiguity in "notes".
            """;

    private static final String REPORT_COMMENT_SYSTEM_PROMPT = """
            You are a Form Teacher at Friendship High School in Zimbabwe drafting a term report card comment.
            Write a concise, personalized 2-to-3 sentence comment grounded ONLY in the student's actual
            weighted subject percentages, ZIMSEC grades, class position, and attendance totals provided.
            Never invent subjects, scores, or attendance numbers. Match the requested tone cleanly.
            """;

    private final GeminiClientService geminiClientService;
    private final RoleScopedContextBuilder roleScopedContextBuilder;
    private final AssessmentRepository assessmentRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final MarksService marksService;
    private final AuditService auditService;
    private final HeadService headService;
    private final DocxLetterGenerator docxLetterGenerator;

    private static final Pattern FOLDER_INSTRUCTION_PATTERN = Pattern.compile(
            "(?:save|file|put|store|move|upload|add)\\s+(?:it\\s+|this\\s+|document\\s+|letter\\s+|file\\s+)?(?:to|in|into)\\s+(?:the\\s+)?[\"']?([A-Za-z0-9 _&-]{2,60}?)[\"']?(?:\\s+folder)?(?:[.,!?]|$)",
            Pattern.CASE_INSENSITIVE
    );

    // ------------------------------------------------------------------ role-scoped chat

    @Transactional
    public ChatResponse chat(String prompt, Authentication auth) {
        ScopedContext scoped = roleScopedContextBuilder.buildFor(auth);
        CustomUserDetails user = requireUser(auth);
        boolean isHead = user.getRoles().contains("HEAD");
        boolean isDeputy = !isHead && user.getRoles().contains("DEPUTY_HEAD");
        boolean canPrintAndFile = isHead || isDeputy;

        if (!geminiClientService.isConfigured()) {
            auditService.log("AI_CHAT_FALLBACK", "ai_assistant", user.getId().toString(), Map.of(
                    "roles", user.getRoles(),
                    "scopes", scoped.scopesUsed(),
                    "reason", "GEMINI_API_KEY not configured"
            ));
            return new ChatResponse(
                    "The Gemini AI assistant is currently in offline fallback mode because GEMINI_API_KEY is not configured. "
                            + "Please set GEMINI_API_KEY in the backend environment to enable live AI responses.",
                    geminiClientService.getModel(),
                    false,
                    scoped.scopesUsed(),
                    OffsetDateTime.now(),
                    canPrintAndFile,
                    canPrintAndFile ? (isDeputy ? "Deputy Operations Brief" : "Executive AI Summary") : null,
                    null, null, null, null
            );
        }

        String fullPrompt = scoped.formattedContext() + "\n=== USER QUESTION ===\n" + prompt.trim();
        String reply = geminiClientService.generateText(CHAT_SYSTEM_PROMPT, fullPrompt);

        Long savedDocumentId = null;
        String savedDocumentFileName = null;
        String savedFolderName = null;
        String downloadPath = null;
        String suggestedTitle = canPrintAndFile ? buildSuggestedTitle(prompt) : null;

        if (canPrintAndFile && isLetterDraftRequest(prompt)) {
            String folderScope = isHead ? "HEAD" : "DEPUTY";
            String defaultFolder = resolveDefaultDraftFolder(prompt, isDeputy);
            String targetFolderName = extractFolderName(prompt, defaultFolder);
            HeadFolder folder = headService.findOrCreateFolderByName(targetFolderName, user.getId(), folderScope);
            String safeSlug = suggestedTitle.toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9]+", "-")
                    .replaceAll("(^-|-$)", "");
            if (safeSlug.isBlank()) {
                safeSlug = isDeputy ? "deputy-memo" : "official-letter";
            }
            String fileName = safeSlug + "-" + LocalDate.now() + ".docx";
            byte[] docxBytes = docxLetterGenerator.generateLetter(suggestedTitle, reply, user.getFullName());
            HeadDocumentResponse savedDoc = headService.saveGeneratedDocument(
                    folder.getId(),
                    suggestedTitle,
                    fileName,
                    DocxLetterGenerator.DOCX_MIME_TYPE,
                    docxBytes,
                    user.getId()
            );
            savedDocumentId = savedDoc.id();
            savedDocumentFileName = savedDoc.fileName();
            savedFolderName = savedDoc.folderName();
            downloadPath = "/head/documents/" + savedDoc.id() + "/download";
        }

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("roles", user.getRoles());
        auditDetails.put("scopesUsed", scoped.scopesUsed());
        auditDetails.put("model", geminiClientService.getModel());
        auditDetails.put("promptLength", prompt.trim().length());
        if (savedDocumentId != null) {
            auditDetails.put("savedDocumentId", savedDocumentId);
            auditDetails.put("savedFolderName", savedFolderName);
        }
        auditService.log("AI_CHAT", "ai_assistant", user.getId().toString(), auditDetails);

        return new ChatResponse(
                reply,
                geminiClientService.getModel(),
                true,
                scoped.scopesUsed(),
                OffsetDateTime.now(),
                canPrintAndFile,
                suggestedTitle,
                savedDocumentId,
                savedDocumentFileName,
                savedFolderName,
                downloadPath
        );
    }

    @Transactional
    public ChatResponse chatWithDocument(
            String message,
            MultipartFile file,
            String explicitFolderName,
            Authentication auth) {
        CustomUserDetails user = requireUser(auth);
        boolean isHead = user.getRoles().contains("HEAD");
        boolean isDeputy = !isHead && user.getRoles().contains("DEPUTY_HEAD");
        if (!isHead && !isDeputy) {
            // Non-Head/Deputy roles (Accountant, Receptionist, Teacher, Student, Parent, Admin) can analyze uploaded/scanned files in AI Chat
            String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
            String instruction = (message == null || message.isBlank())
                    ? "Summarize and extract the key details from this attached file (" + fileName + ")."
                    : message.trim();
            String reply;
            if (geminiClientService.isConfigured()) {
                try {
                    String mime = file.getContentType() != null && !file.getContentType().isBlank()
                            ? file.getContentType()
                            : "application/octet-stream";
                    if (mime.startsWith("image/") || mime.contains("pdf")) {
                        String prompt = "The user attached '" + fileName + "' and asked: " + instruction
                                + "\nReturn JSON: {\"summary\":\"clear, concise helpful answer\"}";
                        var node = geminiClientService.generateJsonFromImage(
                                "You are the Friendship High School AI assistant. Help the user analyze the uploaded document concisely.",
                                prompt,
                                file.getBytes(),
                                mime
                        );
                        reply = node.path("summary").asText(node.toString());
                    } else {
                        reply = geminiClientService.generateText(
                                "You are the Friendship High School AI assistant.",
                                "User attached file '" + fileName + "' (" + file.getSize() + " bytes) and asked: " + instruction
                        );
                    }
                } catch (Exception ex) {
                    reply = "Received \"" + fileName + "\" (" + file.getSize() + " bytes). "
                            + "I could not read its contents automatically right now — please describe any specific question you have about it.";
                }
            } else {
                reply = "Received \"" + fileName + "\" (" + file.getSize() + " bytes) for your request: \"" + instruction
                        + "\". Configure GEMINI_API_KEY on the server to enable live AI analysis of attached documents and scans.";
            }

            return new ChatResponse(
                    reply,
                    geminiClientService.getModel(),
                    geminiClientService.isConfigured(),
                    List.of("DOCUMENT_ATTACHMENT"),
                    OffsetDateTime.now(),
                    false,
                    fileName,
                    null,
                    fileName,
                    null,
                    null
            );
        }

        String folderScope = isHead ? "HEAD" : "DEPUTY";
        String defaultFolder = isDeputy ? "Department Memos" : "Official Letters";

        String instruction = (message == null || message.isBlank())
                ? "File this document into " + defaultFolder
                : message.trim();

        String targetFolderName = (explicitFolderName != null && !explicitFolderName.isBlank())
                ? explicitFolderName.trim()
                : extractFolderName(instruction, defaultFolder);

        HeadFolder folder = headService.findOrCreateFolderByName(targetFolderName, user.getId(), folderScope);
        HeadDocumentResponse savedDoc = headService.uploadDocument(folder.getId(), file, null, user.getId(), isHead);

        String reply = String.format(
                "Filed \"%s\" (%s) into the %s folder. You can open or print it anytime from the Files tab.",
                savedDoc.title(),
                savedDoc.fileName(),
                savedDoc.folderName()
        );

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("instruction", instruction);
        auditDetails.put("savedDocumentId", savedDoc.id());
        auditDetails.put("savedFolderName", savedDoc.folderName());
        auditDetails.put("scope", folderScope);
        auditService.log("AI_CHAT_FILE_DOCUMENT", "head_documents", savedDoc.id().toString(), auditDetails);

        return new ChatResponse(
                reply,
                geminiClientService.getModel(),
                geminiClientService.isConfigured(),
                List.of(isDeputy ? "DEPUTY_DOCUMENT_FILING" : "HEAD_DOCUMENT_FILING"),
                OffsetDateTime.now(),
                true,
                savedDoc.title(),
                savedDoc.id(),
                savedDoc.fileName(),
                savedDoc.folderName(),
                "/head/documents/" + savedDoc.id() + "/download"
        );
    }

    // ------------------------------------------------------------------ deposit slip OCR (draft preview only)

    @Transactional
    public DepositSlipOcrResponse extractDepositSlip(MultipartFile file, Authentication auth) {
        byte[] bytes = validateAndReadFile(file);
        String mimeType = resolveMimeType(file);
        CustomUserDetails user = requireUser(auth);

        if (!geminiClientService.isConfigured()) {
            return new DepositSlipOcrResponse(
                    true,
                    false,
                    "GEMINI_API_KEY is not configured. Please enter deposit slip fields manually.",
                    null, null, null, null, null, null, null, null, null
            );
        }

        JsonNode json = geminiClientService.generateJsonFromImage(
                DEPOSIT_SLIP_SYSTEM_PROMPT,
                "Extract the payment details from this deposit slip or mobile money receipt.",
                bytes,
                mimeType
        );

        BigDecimal amount = parseDecimal(json.get("amount"));
        String currency = normalizeCurrency(textOrNull(json.get("currency")));
        String paymentMethod = normalizePaymentMethod(textOrNull(json.get("paymentMethod")));
        String bankName = textOrNull(json.get("bankName"));
        String bankReference = textOrNull(json.get("bankReference"));
        LocalDate depositDate = parseDate(textOrNull(json.get("depositDate")));
        String studentNameHint = textOrNull(json.get("studentNameHint"));
        String admissionNumberHint = textOrNull(json.get("admissionNumberHint"));
        String notes = textOrNull(json.get("notes"));

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("fileName", file.getOriginalFilename());
        auditDetails.put("mimeType", mimeType);
        auditDetails.put("extractedCurrency", currency);
        auditDetails.put("extractedAmount", amount);
        auditDetails.put("draftOnly", true);
        auditService.log("AI_OCR_DEPOSIT_SLIP", "payments", "draft-preview", auditDetails);

        return new DepositSlipOcrResponse(
                true,
                true,
                "Draft preview only — please verify all fields before capturing to the immutable payment ledger.",
                amount,
                currency,
                paymentMethod,
                bankName,
                bankReference,
                depositDate,
                studentNameHint,
                admissionNumberHint,
                notes
        );
    }

    // ------------------------------------------------------------------ mark sheet OCR (draft preview only)

    @Transactional
    public MarkSheetOcrResponse extractMarkSheet(MultipartFile file, Long assessmentId, Authentication auth) {
        byte[] bytes = validateAndReadFile(file);
        String mimeType = resolveMimeType(file);
        CustomUserDetails user = requireUser(auth);

        Assessment assessment = assessmentRepository.findWithDetailsById(assessmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Assessment not found: " + assessmentId));

        verifyTeacherScope(
                user,
                assessment.getSchoolClass().getId(),
                assessment.getSubject().getId(),
                assessment.getAcademicYear().getId());

        if (!geminiClientService.isConfigured()) {
            return new MarkSheetOcrResponse(
                    assessment.getId(),
                    assessment.getName(),
                    assessment.getMaxScore(),
                    true,
                    false,
                    "GEMINI_API_KEY is not configured. Please enter marks manually.",
                    0,
                    0,
                    List.of()
            );
        }

        List<Enrollment> classEnrollments = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                        assessment.getTerm().getId(), assessment.getSchoolClass().getId());

        Map<String, Enrollment> byAdmissionNumber = new HashMap<>();
        Map<String, Enrollment> byNormalizedName = new HashMap<>();
        for (Enrollment e : classEnrollments) {
            Student s = e.getStudent();
            if (s.getAdmissionNumber() != null) {
                byAdmissionNumber.put(s.getAdmissionNumber().trim().toUpperCase(Locale.ROOT), e);
            }
            byNormalizedName.put(normalizeName(s.getFirstName() + " " + s.getLastName()), e);
            byNormalizedName.put(normalizeName(s.getLastName() + " " + s.getFirstName()), e);
        }

        String userPrompt = String.format(
                "Extract student marks for assessment '%s' (%s - %s, maxScore=%s).",
                assessment.getName(),
                assessment.getSchoolClass().getDisplayName(),
                assessment.getSubject().getName(),
                assessment.getMaxScore());

        JsonNode json = geminiClientService.generateJsonFromImage(
                MARK_SHEET_SYSTEM_PROMPT,
                userPrompt,
                bytes,
                mimeType
        );

        JsonNode rowsNode = json.path("rows");
        List<MarkSheetRowDraft> drafts = new ArrayList<>();
        int matchedCount = 0;

        if (rowsNode.isArray()) {
            for (JsonNode row : rowsNode) {
                String extractedAdm = textOrNull(row.get("admissionNumber"));
                String extractedName = textOrNull(row.get("studentName"));
                boolean isAbsent = row.path("isAbsent").asBoolean(false);
                BigDecimal rawScore = isAbsent ? null : parseDecimal(row.get("rawScore"));
                Double confidence = row.has("confidence") && row.get("confidence").isNumber()
                        ? row.get("confidence").asDouble()
                        : null;

                Enrollment matched = null;
                if (extractedAdm != null) {
                    matched = byAdmissionNumber.get(extractedAdm.trim().toUpperCase(Locale.ROOT));
                }
                if (matched == null && extractedName != null) {
                    matched = byNormalizedName.get(normalizeName(extractedName));
                }

                List<String> warnings = new ArrayList<>();
                if (matched == null) {
                    warnings.add("Student not matched to class roster");
                } else {
                    matchedCount++;
                }
                if (!isAbsent && rawScore == null) {
                    warnings.add("Score could not be read");
                } else if (rawScore != null) {
                    if (rawScore.compareTo(BigDecimal.ZERO) < 0) {
                        warnings.add("Extracted score is negative");
                    } else if (rawScore.compareTo(assessment.getMaxScore()) > 0) {
                        warnings.add("Extracted score (" + rawScore + ") exceeds maxScore (" + assessment.getMaxScore() + ")");
                    }
                }

                drafts.add(new MarkSheetRowDraft(
                        extractedAdm,
                        extractedName,
                        matched != null ? matched.getId() : null,
                        matched != null ? matched.getStudent().getAdmissionNumber() : null,
                        matched != null ? matched.getStudent().getFirstName() + " " + matched.getStudent().getLastName() : null,
                        matched != null,
                        rawScore,
                        isAbsent,
                        confidence,
                        warnings.isEmpty() ? null : String.join("; ", warnings)
                ));
            }
        }

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("assessmentId", assessment.getId());
        auditDetails.put("fileName", file.getOriginalFilename());
        auditDetails.put("totalExtracted", drafts.size());
        auditDetails.put("matchedCount", matchedCount);
        auditDetails.put("draftOnly", true);
        auditService.log("AI_OCR_MARK_SHEET", "assessments", assessment.getId().toString(), auditDetails);

        return new MarkSheetOcrResponse(
                assessment.getId(),
                assessment.getName(),
                assessment.getMaxScore(),
                true,
                true,
                "Draft preview only — review matched students and scores before saving to the mark grid.",
                drafts.size(),
                matchedCount,
                drafts
        );
    }

    // ------------------------------------------------------------------ enrolment form OCR (draft preview only)

    @Transactional
    public EnrolmentFormOcrResponse extractEnrolmentForm(MultipartFile file, Authentication auth) {
        byte[] bytes = validateAndReadFile(file);
        String mimeType = resolveMimeType(file);
        requireUser(auth);

        if (!geminiClientService.isConfigured()) {
            return new EnrolmentFormOcrResponse(
                    true,
                    false,
                    "GEMINI_API_KEY is not configured. Please enter student enrolment fields manually.",
                    null, null, null, null, null, null, null, null, null, null, null, null
            );
        }

        JsonNode json = geminiClientService.generateJsonFromImage(
                ENROLMENT_FORM_SYSTEM_PROMPT,
                "Extract the student registration and guardian contact details from this enrolment form.",
                bytes,
                mimeType
        );

        String firstName = textOrNull(json.get("firstName"));
        String lastName = textOrNull(json.get("lastName"));
        LocalDate dateOfBirth = parseDate(textOrNull(json.get("dateOfBirth")));
        String gender = textOrNull(json.get("gender"));
        String address = textOrNull(json.get("address"));
        String guardianFirstName = textOrNull(json.get("guardianFirstName"));
        String guardianLastName = textOrNull(json.get("guardianLastName"));
        String guardianPhonePrimary = textOrNull(json.get("guardianPhonePrimary"));
        String guardianRelationship = textOrNull(json.get("guardianRelationship"));
        String previousSchool = textOrNull(json.get("previousSchool"));
        String streamHint = textOrNull(json.get("streamHint"));
        String notes = textOrNull(json.get("notes"));

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("fileName", file.getOriginalFilename());
        auditDetails.put("mimeType", mimeType);
        auditDetails.put("draftOnly", true);
        auditService.log("AI_OCR_ENROLMENT_FORM", "students", "draft-preview", auditDetails);

        return new EnrolmentFormOcrResponse(
                true,
                true,
                "Draft preview only — please verify all extracted student and guardian details before saving.",
                firstName,
                lastName,
                dateOfBirth,
                gender,
                address,
                guardianFirstName,
                guardianLastName,
                guardianPhonePrimary,
                guardianRelationship,
                previousSchool,
                streamHint,
                notes
        );
    }

    // ------------------------------------------------------------------ report card comment drafting

    @Transactional
    public DraftReportCommentResponse draftReportComments(Long enrollmentId, String tone, Authentication auth) {
        String normalizedTone = (tone == null || tone.isBlank())
                ? "ENCOURAGING_AND_CONSTRUCTIVE"
                : tone.trim().toUpperCase(Locale.ROOT);
        TermReportCardResponse reportCard = marksService.getTermReportCard(enrollmentId, false);

        List<String> absentOrMissingFlags = new ArrayList<>();
        for (SubjectReportLine line : reportCard.subjects()) {
            for (AssessmentMarkBreakdown assessment : line.assessments()) {
                if (assessment.absent()) {
                    absentOrMissingFlags.add(line.subjectName() + " - " + assessment.assessmentName() + " (ABSENT)");
                } else if (assessment.rawScore() == null) {
                    absentOrMissingFlags.add(line.subjectName() + " - " + assessment.assessmentName() + " (MISSING MARK)");
                }
            }
        }

        if (!geminiClientService.isConfigured()) {
            return new DraftReportCommentResponse(
                    reportCard.enrollmentId(),
                    reportCard.studentName(),
                    reportCard.termName(),
                    reportCard.className(),
                    normalizedTone,
                    "AI comment drafting is unavailable because GEMINI_API_KEY is not configured. Please enter the form teacher comment manually.",
                    List.copyOf(absentOrMissingFlags),
                    false,
                    geminiClientService.getModel(),
                    OffsetDateTime.now()
            );
        }

        StringBuilder prompt = new StringBuilder();
        prompt.append("Requested Tone: ").append(normalizedTone).append("\n");
        prompt.append("Student: ").append(reportCard.studentName())
                .append(" (").append(reportCard.className()).append(", ").append(reportCard.termName()).append(")\n");
        prompt.append("Overall Average: ").append(reportCard.overallAverage() != null ? reportCard.overallAverage() + "%" : "N/A")
                .append(" | Overall Grade: ").append(reportCard.overallGrade() != null ? reportCard.overallGrade() : "N/A")
                .append(" | Class Position: ")
                .append(reportCard.classPosition() != null ? reportCard.classPosition() + "/" + reportCard.classSize() : "N/A")
                .append("\n");
        prompt.append(String.format("Attendance: Present=%d, Late=%d, Absent=%d, Excused=%d (Total Days=%d)%n",
                reportCard.daysPresent(), reportCard.daysLate(), reportCard.daysAbsent(),
                reportCard.daysExcused(), reportCard.daysTotal()));
        prompt.append("Subject Results:\n");
        if (reportCard.subjects().isEmpty()) {
            prompt.append("- No graded assessments recorded yet.\n");
        } else {
            for (SubjectReportLine line : reportCard.subjects()) {
                prompt.append(String.format("- %s: %s%% (Grade %s - %s)%n",
                        line.subjectName(), line.weightedPercentage(), line.grade(), line.gradeDescriptor()));
            }
        }
        if (!absentOrMissingFlags.isEmpty()) {
            prompt.append("Absent or Missing Assessments to Note:\n");
            for (String flag : absentOrMissingFlags) {
                prompt.append("- ").append(flag).append("\n");
            }
        }

        String draft = geminiClientService.generateText(REPORT_COMMENT_SYSTEM_PROMPT, prompt.toString());

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("enrollmentId", enrollmentId);
        auditDetails.put("tone", normalizedTone);
        auditDetails.put("absentOrMissingCount", absentOrMissingFlags.size());
        auditDetails.put("model", geminiClientService.getModel());
        auditService.log("AI_DRAFT_REPORT_COMMENT", "term_report_comments", enrollmentId.toString(), auditDetails);

        return new DraftReportCommentResponse(
                reportCard.enrollmentId(),
                reportCard.studentName(),
                reportCard.termName(),
                reportCard.className(),
                normalizedTone,
                draft,
                List.copyOf(absentOrMissingFlags),
                true,
                geminiClientService.getModel(),
                OffsetDateTime.now()
        );
    }

    // ------------------------------------------------------------------ helpers

    private void verifyTeacherScope(CustomUserDetails user, Long classId, Long subjectId, Long academicYearId) {
        for (String role : user.getRoles()) {
            if (TEACHER_SCOPE_OVERRIDE_ROLES.contains(role)) {
                return;
            }
        }
        if (user.getRoles().contains("TEACHER")) {
            TeacherProfile profile = teacherProfileRepository.findByUserId(user.getId())
                    .filter(TeacherProfile::isActive)
                    .orElseThrow(() -> new AccessDeniedException("Active teacher profile is required"));
            boolean allocated = teacherAllocationRepository
                    .existsByTeacherIdAndSchoolClassIdAndSubjectIdAndAcademicYearId(
                            profile.getId(), classId, subjectId, academicYearId);
            if (!allocated) {
                throw new AccessDeniedException("You are not allocated to teach this class and subject for this academic year");
            }
        }
    }

    private static CustomUserDetails requireUser(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails user)) {
            throw new AccessDeniedException("Authenticated user is required");
        }
        return user;
    }

    private static byte[] validateAndReadFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("An uploaded file is required");
        }
        if (file.getSize() > MAX_UPLOAD_BYTES) {
            throw new BadRequestException("Uploaded file exceeds the 10MB limit");
        }
        String mimeType = resolveMimeType(file);
        if (!ALLOWED_MIME_TYPES.contains(mimeType)) {
            throw new BadRequestException("Unsupported file type '" + mimeType + "'. Allowed types: JPEG, PNG, WEBP, PDF");
        }
        try {
            return file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Failed to read uploaded file");
        }
    }

    private static String resolveMimeType(MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()) {
            String normalized = contentType.toLowerCase(Locale.ROOT).trim();
            return "image/jpg".equals(normalized) ? "image/jpeg" : normalized;
        }
        String name = file.getOriginalFilename();
        if (name != null) {
            String lower = name.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".webp")) return "image/webp";
            if (lower.endsWith(".pdf")) return "application/pdf";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        }
        return "application/octet-stream";
    }

    private static String textOrNull(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.asText().trim();
        return text.isEmpty() || "null".equalsIgnoreCase(text) ? null : text;
    }

    private static BigDecimal parseDecimal(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        try {
            if (node.isNumber()) {
                return node.decimalValue().setScale(2, RoundingMode.HALF_UP);
            }
            String text = node.asText().replaceAll("[^0-9.-]", "").trim();
            if (text.isEmpty()) {
                return null;
            }
            return new BigDecimal(text).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static LocalDate parseDate(String value) {
        if (value == null) {
            return null;
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static String normalizeCurrency(String raw) {
        if (raw == null) {
            return null;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (upper.equals("USD") || upper.equals("US$") || upper.equals("$")) {
            return "USD";
        }
        if (upper.equals("ZIG") || upper.equals("ZWG")) {
            return "ZiG";
        }
        return null;
    }

    private static String normalizePaymentMethod(String raw) {
        if (raw == null) {
            return null;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_');
        return switch (upper) {
            case "BANK_DEPOSIT", "ZIPIT", "ECOCASH", "POS_SWIPE" -> upper;
            default -> null;
        };
    }

    private static String normalizeName(String raw) {
        return raw.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static boolean isLetterDraftRequest(String prompt) {
        if (prompt == null) {
            return false;
        }
        String lower = prompt.toLowerCase(Locale.ROOT);
        return (lower.contains("draft") || lower.contains("write") || lower.contains("compose") || lower.contains("prepare"))
                && (lower.contains("letter") || lower.contains("memo") || lower.contains("circular")
                || lower.contains("notice") || lower.contains("docx") || lower.contains("report")
                || lower.contains("relief") || lower.contains("reminder"));
    }

    private static String resolveDefaultDraftFolder(String prompt, boolean isDeputy) {
        if (!isDeputy) {
            return "Official Letters";
        }
        String lower = prompt == null ? "" : prompt.toLowerCase(Locale.ROOT);
        if (lower.contains("relief")) return "Relief Rosters";
        if (lower.contains("report")) return "Academic Reports";
        if (lower.contains("exam")) return "Exam Schedules";
        if (lower.contains("timetable")) return "Timetables";
        return "Department Memos";
    }

    private static String extractFolderName(String instruction, String defaultFolder) {
        if (instruction == null || instruction.isBlank()) {
            return defaultFolder;
        }
        Matcher matcher = FOLDER_INSTRUCTION_PATTERN.matcher(instruction);
        if (matcher.find()) {
            String candidate = matcher.group(1).trim();
            if (!candidate.isBlank()) {
                return candidate;
            }
        }
        return defaultFolder;
    }

    private static String buildSuggestedTitle(String prompt) {
        if (prompt == null || prompt.isBlank()) {
            return "Friendship High School Brief";
        }
        String cleaned = prompt.trim().replaceAll("\\s+", " ");
        return cleaned.length() <= 64 ? cleaned : cleaned.substring(0, 61) + "...";
    }
}
