package com.friendshiphigh.seniormaster;

import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Subject;
import com.friendshiphigh.academics.SubjectRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.ai.GeminiClientService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertTimetableSlotRequest;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.BulkConfirmTimetableRequest;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.BulkConfirmTimetableResponse;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.TimetableParsePreviewResponse;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.TimetablePreviewRow;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TimetableUploadService {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final Set<String> VALID_DAYS = Set.of(
            "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"
    );

    private final SchoolPeriodRepository schoolPeriodRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final TermRepository termRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final SeniorMasterService seniorMasterService;
    private final GeminiClientService geminiClientService;

    @Transactional(readOnly = true)
    public String generateCsvTemplate() {
        Long schoolId = TenantContext.resolveCurrentSchoolIdOrNull();
        List<SchoolPeriod> periods = schoolId != null
                ? schoolPeriodRepository.findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId)
                : schoolPeriodRepository.findByOrderBySortOrderAscStartTimeAsc();
        List<SchoolPeriod> teachable = periods.stream().filter(SchoolPeriod::isTeachable).toList();
        List<SchoolClass> classes = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        List<Subject> subjects = subjectRepository.findByActiveTrueOrderByNameAsc();
        List<User> teachers = userRepository.findAllByOrderByFullNameAsc().stream()
                .filter(User::isActive)
                .filter(u -> u.getRoles() != null && u.getRoles().stream()
                        .anyMatch(r -> Set.of("TEACHER", "HOD", "SENIOR_TEACHER").contains(r.getName())))
                .toList();

        StringBuilder sb = new StringBuilder();
        sb.append("Day,Period,StartTime,EndTime,Class,Subject,Teacher\n");

        String sampleClass = !classes.isEmpty() ? classes.get(0).getDisplayName() : "Form 1A";
        String sampleSubject1 = !subjects.isEmpty() ? subjects.get(0).getName() : "Mathematics";
        String sampleSubject2 = subjects.size() > 1 ? subjects.get(1).getName() : "English Language";
        String sampleTeacher = !teachers.isEmpty() ? teachers.get(0).getFullName() : "T. Moyo";

        if (!teachable.isEmpty()) {
            SchoolPeriod p1 = teachable.get(0);
            sb.append(csvRow("MONDAY", p1.getLabel(), p1.getStartTime().format(HH_MM), p1.getEndTime().format(HH_MM),
                    sampleClass, sampleSubject1, sampleTeacher));
            if (teachable.size() > 1) {
                SchoolPeriod p2 = teachable.get(1);
                sb.append(csvRow("MONDAY", p2.getLabel(), p2.getStartTime().format(HH_MM), p2.getEndTime().format(HH_MM),
                        sampleClass, sampleSubject2, sampleTeacher));
            }
        } else {
            sb.append(csvRow("MONDAY", "Period 1", "07:30", "08:10", sampleClass, sampleSubject1, sampleTeacher));
            sb.append(csvRow("MONDAY", "Period 2", "08:10", "08:50", sampleClass, sampleSubject2, sampleTeacher));
        }
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public TimetableParsePreviewResponse parseForPreview(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please attach a timetable file (CSV, Excel, PDF, or image).");
        }

        Long schoolId = TenantContext.resolveCurrentSchoolIdOrNull();
        List<SchoolPeriod> periods = schoolId != null
                ? schoolPeriodRepository.findBySchoolIdOrderBySortOrderAscStartTimeAsc(schoolId)
                : schoolPeriodRepository.findByOrderBySortOrderAscStartTimeAsc();
        List<SchoolClass> classes = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        List<Subject> subjects = subjectRepository.findByActiveTrueOrderByNameAsc();
        List<User> teachers = userRepository.findAllByOrderByFullNameAsc().stream()
                .filter(User::isActive)
                .toList();

        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "timetable";
        String lowerName = fileName.toLowerCase(Locale.ROOT);
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ROOT) : "";

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded file: " + ex.getMessage());
        }

        List<String> warnings = new ArrayList<>();
        if (periods.isEmpty()) {
            warnings.add("No Bell Schedule periods configured yet. Set up your school's Bell Schedule first for best matching.");
        }

        List<ExtractedRow> extractedRows;
        if (lowerName.endsWith(".csv") || contentType.contains("csv")) {
            String text = new String(bytes, StandardCharsets.UTF_8);
            extractedRows = parseCsvDeterministic(text);
        } else if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")
                || contentType.contains("spreadsheet") || contentType.contains("excel")) {
            String text = extractExcelText(bytes);
            extractedRows = parseTextWithGeminiOrFallback(text, periods, classes, subjects, teachers, warnings);
        } else if (lowerName.endsWith(".docx") || contentType.contains("wordprocessingml")) {
            String text = extractDocxText(bytes);
            extractedRows = parseTextWithGeminiOrFallback(text, periods, classes, subjects, teachers, warnings);
        } else if (lowerName.endsWith(".pdf") || contentType.contains("pdf")
                || contentType.startsWith("image/")
                || lowerName.endsWith(".png") || lowerName.endsWith(".jpg")
                || lowerName.endsWith(".jpeg") || lowerName.endsWith(".webp")) {
            String mime = resolveMimeType(lowerName, contentType);
            extractedRows = parseBinaryWithGemini(bytes, mime, periods, classes, subjects, teachers, warnings);
        } else {
            throw new BadRequestException("Unsupported file type. Upload a CSV, Excel (.xlsx), PDF, or image.");
        }

        // Build lesson number lookup for teachable periods
        Map<Long, Integer> lessonNumberByPeriodId = new HashMap<>();
        int lessonIdx = 1;
        for (SchoolPeriod p : periods) {
            if (p.isTeachable()) {
                lessonNumberByPeriodId.put(p.getId(), lessonIdx++);
            }
        }

        List<TimetablePreviewRow> rows = new ArrayList<>();
        int readyCount = 0;
        int needsReviewCount = 0;
        int rowIdx = 1;

        for (ExtractedRow raw : extractedRows) {
            String normalizedDay = normalizeDay(raw.day);
            SchoolPeriod matchedPeriod = matchPeriod(raw.period, raw.startTime, raw.endTime, periods);
            SchoolClass matchedClass = matchClass(raw.className, classes);
            Subject matchedSubject = matchSubject(raw.subjectName, subjects);
            User matchedTeacher = matchTeacher(raw.teacherName, teachers);

            List<String> rowWarnings = new ArrayList<>();
            if (normalizedDay == null) {
                rowWarnings.add("Invalid/missing day: " + safe(raw.day));
            }
            if (matchedPeriod == null) {
                rowWarnings.add("Unmatched period: " + safe(raw.period != null ? raw.period : raw.startTime));
            } else if (!matchedPeriod.isTeachable()) {
                rowWarnings.add("Period '" + matchedPeriod.getLabel() + "' is a " + matchedPeriod.getPeriodType() + " block");
            }
            if (matchedClass == null) {
                rowWarnings.add("Unmatched class: " + safe(raw.className));
            }
            if (matchedSubject == null) {
                rowWarnings.add("Unmatched subject: " + safe(raw.subjectName));
            }
            if (raw.teacherName != null && !raw.teacherName.isBlank() && matchedTeacher == null) {
                rowWarnings.add("Unmatched teacher: " + raw.teacherName.trim());
            }

            boolean ready = normalizedDay != null
                    && matchedPeriod != null && matchedPeriod.isTeachable()
                    && matchedClass != null
                    && matchedSubject != null;

            if (ready) {
                readyCount++;
            } else {
                needsReviewCount++;
            }

            rows.add(new TimetablePreviewRow(
                    rowIdx++,
                    normalizedDay != null ? normalizedDay : "MONDAY",
                    raw.period,
                    raw.startTime,
                    raw.endTime,
                    raw.className,
                    raw.subjectName,
                    raw.teacherName,
                    matchedPeriod != null ? matchedPeriod.getId() : null,
                    matchedPeriod != null ? matchedPeriod.getLabel() : null,
                    matchedPeriod != null ? lessonNumberByPeriodId.get(matchedPeriod.getId()) : null,
                    matchedPeriod != null ? matchedPeriod.getStartTime().format(HH_MM) : raw.startTime,
                    matchedPeriod != null ? matchedPeriod.getEndTime().format(HH_MM) : raw.endTime,
                    matchedClass != null ? matchedClass.getId() : null,
                    matchedClass != null ? matchedClass.getDisplayName() : null,
                    matchedSubject != null ? matchedSubject.getId() : null,
                    matchedSubject != null ? matchedSubject.getName() : null,
                    matchedTeacher != null ? matchedTeacher.getId() : null,
                    matchedTeacher != null ? matchedTeacher.getFullName() : null,
                    raw.room,
                    ready ? "READY" : "NEEDS_REVIEW",
                    rowWarnings.isEmpty() ? null : String.join("; ", rowWarnings)
            ));
        }

        if (rows.isEmpty() && warnings.isEmpty()) {
            warnings.add("No timetable rows could be extracted from '" + fileName + "'.");
        }

        return new TimetableParsePreviewResponse(
                fileName,
                rows.size(),
                readyCount,
                needsReviewCount,
                warnings,
                rows
        );
    }

    @Transactional
    public BulkConfirmTimetableResponse bulkConfirm(BulkConfirmTimetableRequest request, Long actorUserId) {
        Term term = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst())
                .orElseThrow(() -> new BadRequestException("No active academic term configured."));

        if (request.replaceExisting()) {
            timetableSlotRepository.deleteByTermId(term.getId());
            timetableSlotRepository.flush();
        }

        int saved = 0;
        for (var row : request.rows()) {
            UpsertTimetableSlotRequest slotReq = new UpsertTimetableSlotRequest(
                    row.classId(),
                    row.subjectId(),
                    row.secondarySubjectId(),
                    row.teacherId(),
                    row.dayOfWeek(),
                    row.periodId(),
                    1,
                    row.room()
            );
            seniorMasterService.upsertTimetableSlot(null, slotReq, actorUserId);
            saved++;
        }

        return new BulkConfirmTimetableResponse(
                saved,
                "Saved " + saved + " timetable slot(s) successfully."
        );
    }

    // ------------------------------------------------------------------ Deterministic CSV Parser

    private List<ExtractedRow> parseCsvDeterministic(String csvText) {
        List<ExtractedRow> out = new ArrayList<>();
        if (csvText == null || csvText.isBlank()) {
            return out;
        }
        String[] lines = csvText.split("\\r?\\n");
        int dayIdx = 0, periodIdx = 1, startIdx = 2, endIdx = 3, classIdx = 4, subjectIdx = 5, teacherIdx = 6, roomIdx = -1;
        boolean headerProcessed = false;

        for (String rawLine : lines) {
            if (rawLine == null || rawLine.trim().isEmpty()) {
                continue;
            }
            List<String> cols = parseCsvLine(rawLine);
            if (!headerProcessed) {
                headerProcessed = true;
                String joined = String.join(",", cols).toLowerCase(Locale.ROOT);
                if (joined.contains("day") && (joined.contains("subject") || joined.contains("class"))) {
                    for (int i = 0; i < cols.size(); i++) {
                        String h = cols.get(i).trim().toLowerCase(Locale.ROOT).replaceAll("[\\s_]+", "");
                        if (h.equals("day") || h.equals("dayofweek")) dayIdx = i;
                        else if (h.equals("period") || h.equals("periodnumber")) periodIdx = i;
                        else if (h.equals("starttime") || h.equals("start")) startIdx = i;
                        else if (h.equals("endtime") || h.equals("end")) endIdx = i;
                        else if (h.equals("class") || h.equals("classname")) classIdx = i;
                        else if (h.equals("subject") || h.equals("subjectname")) subjectIdx = i;
                        else if (h.equals("teacher") || h.equals("teachername")) teacherIdx = i;
                        else if (h.equals("room")) roomIdx = i;
                    }
                    continue;
                }
            }

            String day = getCol(cols, dayIdx);
            String period = getCol(cols, periodIdx);
            String start = getCol(cols, startIdx);
            String end = getCol(cols, endIdx);
            String cls = getCol(cols, classIdx);
            String subj = getCol(cols, subjectIdx);
            String teacher = getCol(cols, teacherIdx);
            String room = roomIdx >= 0 ? getCol(cols, roomIdx) : null;

            if (isBlank(day) && isBlank(cls) && isBlank(subj)) {
                continue;
            }
            out.add(new ExtractedRow(day, period, start, end, cls, subj, teacher, room));
        }
        return out;
    }

    private static List<String> parseCsvLine(String line) {
        List<String> result = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cur.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (c == ',' && !inQuotes) {
                result.add(cur.toString().trim());
                cur.setLength(0);
            } else {
                cur.append(c);
            }
        }
        result.add(cur.toString().trim());
        return result;
    }

    // ------------------------------------------------------------------ Gemini OCR / Document Extraction

    private List<ExtractedRow> parseTextWithGeminiOrFallback(
            String text,
            List<SchoolPeriod> periods,
            List<SchoolClass> classes,
            List<Subject> subjects,
            List<User> teachers,
            List<String> warnings) {
        if (text == null || text.isBlank()) {
            warnings.add("The uploaded document contained no readable text.");
            return List.of();
        }
        if (geminiClientService.isConfigured()) {
            try {
                String prompt = buildPrompt(periods, classes, subjects, teachers)
                        + "\n\nTIMETABLE CONTENT:\n"
                        + (text.length() > 24000 ? text.substring(0, 24000) : text);
                String rawJson = geminiClientService.generateText(SYSTEM_INSTRUCTION, prompt);
                List<ExtractedRow> parsed = parseJsonText(rawJson);
                if (!parsed.isEmpty()) {
                    return parsed;
                }
            } catch (Exception ex) {
                log.warn("Gemini text timetable parse failed: {}", ex.getMessage());
                warnings.add("AI parser unavailable; used tabular fallback.");
            }
        }
        return parseCsvDeterministic(text.replace("|", ",").replace("\t", ","));
    }

    private List<ExtractedRow> parseBinaryWithGemini(
            byte[] bytes,
            String mimeType,
            List<SchoolPeriod> periods,
            List<SchoolClass> classes,
            List<Subject> subjects,
            List<User> teachers,
            List<String> warnings) {
        if (!geminiClientService.isConfigured()) {
            warnings.add("GEMINI_API_KEY is not configured. Upload a CSV timetable or configure Gemini for PDF/image OCR.");
            return List.of();
        }
        try {
            JsonNode root = geminiClientService.generateJsonFromImage(
                    SYSTEM_INSTRUCTION,
                    buildPrompt(periods, classes, subjects, teachers),
                    bytes,
                    mimeType
            );
            return extractRowsFromJsonNode(root);
        } catch (Exception ex) {
            log.warn("Gemini multimodal timetable parse failed: {}", ex.getMessage());
            warnings.add("Unable to parse PDF/image timetable with AI: " + ex.getMessage());
            return List.of();
        }
    }

    private List<ExtractedRow> parseJsonText(String rawText) {
        String cleaned = rawText.trim();
        if (cleaned.startsWith("```")) {
            int idx = cleaned.indexOf('\n');
            if (idx > 0) cleaned = cleaned.substring(idx + 1);
            if (cleaned.endsWith("```")) cleaned = cleaned.substring(0, cleaned.length() - 3);
        }
        try {
            JsonNode root = new tools.jackson.databind.ObjectMapper().readTree(cleaned.trim());
            return extractRowsFromJsonNode(root);
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<ExtractedRow> extractRowsFromJsonNode(JsonNode root) {
        JsonNode arr = root.isArray() ? root : root.path("rows");
        if (!arr.isArray()) arr = root.path("entries");
        if (!arr.isArray()) arr = root.path("slots");
        if (!arr.isArray()) return List.of();

        List<ExtractedRow> out = new ArrayList<>();
        for (JsonNode n : arr) {
            String day = textOrNull(n, "dayOfWeek", "day");
            String period = textOrNull(n, "period", "periodLabel", "periodNumber");
            String startTime = textOrNull(n, "startTime", "start");
            String endTime = textOrNull(n, "endTime", "end");
            String className = textOrNull(n, "className", "class");
            String subjectName = textOrNull(n, "subjectName", "subject");
            String teacherName = textOrNull(n, "teacherName", "teacher");
            String room = textOrNull(n, "room");
            out.add(new ExtractedRow(day, period, startTime, endTime, className, subjectName, teacherName, room));
        }
        return out;
    }

    // ------------------------------------------------------------------ Matchers

    private static SchoolPeriod matchPeriod(
            String rawPeriod,
            String rawStart,
            String rawEnd,
            List<SchoolPeriod> periods) {
        if (periods.isEmpty()) return null;

        String pNorm = normalizeToken(rawPeriod);
        String sNorm = normalizeTime(rawStart);
        String eNorm = normalizeTime(rawEnd);

        // 1. Exact start/end time match
        if (sNorm != null) {
            for (SchoolPeriod sp : periods) {
                String spStart = sp.getStartTime().format(HH_MM);
                String spEnd = sp.getEndTime().format(HH_MM);
                if (spStart.equals(sNorm) && (eNorm == null || spEnd.equals(eNorm))) {
                    return sp;
                }
            }
        }

        // 2. Label match (e.g. "Period 1", "P1", "Break")
        if (!pNorm.isEmpty()) {
            for (SchoolPeriod sp : periods) {
                if (normalizeToken(sp.getLabel()).equals(pNorm)) {
                    return sp;
                }
            }
            // Match numeric period ("1" or "P1" -> 1st teachable period)
            String digits = pNorm.replaceAll("[^0-9]", "");
            if (!digits.isEmpty() && pNorm.startsWith("p") || pNorm.matches("\\d+")) {
                try {
                    int num = Integer.parseInt(digits);
                    List<SchoolPeriod> teachable = periods.stream().filter(SchoolPeriod::isTeachable).toList();
                    if (num >= 1 && num <= teachable.size()) {
                        return teachable.get(num - 1);
                    }
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return null;
    }

    private static SchoolClass matchClass(String raw, List<SchoolClass> classes) {
        String needle = normalizeToken(raw);
        if (needle.isEmpty()) return null;
        for (SchoolClass c : classes) {
            String d = normalizeToken(c.getDisplayName());
            String shortName = (c.getFormLevel() + normalizeToken(c.getStreamName()));
            if (d.equals(needle) || shortName.equals(needle) || ("form" + shortName).equals(needle)) {
                return c;
            }
        }
        for (SchoolClass c : classes) {
            String d = normalizeToken(c.getDisplayName());
            if (d.contains(needle) || needle.contains(d)) {
                return c;
            }
        }
        return null;
    }

    private static Subject matchSubject(String raw, List<Subject> subjects) {
        String needle = normalizeToken(raw);
        if (needle.isEmpty()) return null;
        for (Subject s : subjects) {
            if (normalizeToken(s.getCode()).equals(needle) || normalizeToken(s.getName()).equals(needle)) {
                return s;
            }
        }
        for (Subject s : subjects) {
            String name = normalizeToken(s.getName());
            if (name.contains(needle) || needle.contains(name)) {
                return s;
            }
        }
        return null;
    }

    private static User matchTeacher(String raw, List<User> teachers) {
        String needle = normalizeToken(raw);
        if (needle.isEmpty()) return null;
        for (User u : teachers) {
            if (normalizeToken(u.getFullName()).equals(needle) || normalizeToken(u.getUsername()).equals(needle)) {
                return u;
            }
        }
        for (User u : teachers) {
            String full = normalizeToken(u.getFullName());
            if (full.contains(needle) || needle.contains(full)) {
                return u;
            }
        }
        return null;
    }

    // ------------------------------------------------------------------ Helpers

    private String extractExcelText(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        DataFormatter formatter = new DataFormatter();
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
            for (int s = 0; s < wb.getNumberOfSheets(); s++) {
                Sheet sheet = wb.getSheetAt(s);
                sb.append("=== SHEET: ").append(sheet.getSheetName()).append(" ===\n");
                for (Row row : sheet) {
                    List<String> cells = new ArrayList<>();
                    for (int c = 0; c < row.getLastCellNum(); c++) {
                        Cell cell = row.getCell(c);
                        cells.add(cell != null ? formatter.formatCellValue(cell).trim() : "");
                    }
                    String line = String.join(" | ", cells).trim();
                    if (!line.replace("|", "").trim().isEmpty()) {
                        sb.append(line).append("\n");
                    }
                }
            }
        } catch (Exception ex) {
            throw new BadRequestException("Unable to read Excel file: " + ex.getMessage());
        }
        return sb.toString();
    }

    private String extractDocxText(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            for (XWPFParagraph p : doc.getParagraphs()) {
                if (p.getText() != null && !p.getText().isBlank()) {
                    sb.append(p.getText().trim()).append("\n");
                }
            }
            for (XWPFTable table : doc.getTables()) {
                for (XWPFTableRow row : table.getRows()) {
                    List<String> cells = new ArrayList<>();
                    for (XWPFTableCell cell : row.getTableCells()) {
                        cells.add(cell.getText() != null ? cell.getText().replace("\n", " ").trim() : "");
                    }
                    String line = String.join(" | ", cells).trim();
                    if (!line.replace("|", "").trim().isEmpty()) {
                        sb.append(line).append("\n");
                    }
                }
            }
        } catch (Exception ex) {
            throw new BadRequestException("Unable to read Word file: " + ex.getMessage());
        }
        return sb.toString();
    }

    private static String buildPrompt(
            List<SchoolPeriod> periods,
            List<SchoolClass> classes,
            List<Subject> subjects,
            List<User> teachers) {
        String periodList = periods.stream()
                .map(p -> p.getLabel() + " (" + p.getStartTime().format(HH_MM) + "-" + p.getEndTime().format(HH_MM) + ", " + p.getPeriodType() + ")")
                .collect(Collectors.joining("; "));
        String classList = classes.stream().map(SchoolClass::getDisplayName).collect(Collectors.joining(", "));
        String subjectList = subjects.stream().map(s -> s.getName() + " [" + s.getCode() + "]").collect(Collectors.joining(", "));
        String teacherList = teachers.stream().map(User::getFullName).collect(Collectors.joining(", "));

        return "Extract every timetable lesson slot into JSON: {\"rows\": [{\"dayOfWeek\": \"MONDAY\", \"period\": \"Period 1\", "
                + "\"startTime\": \"07:30\", \"endTime\": \"08:10\", \"className\": \"Form 1A\", \"subjectName\": \"Mathematics\", "
                + "\"teacherName\": \"T. Moyo\", \"room\": \"\"}]}.\n"
                + "SCHOOL BELL SCHEDULE: " + periodList + "\n"
                + "SCHOOL CLASSES: " + classList + "\n"
                + "SCHOOL SUBJECTS: " + subjectList + "\n"
                + "SCHOOL TEACHERS: " + teacherList;
    }

    private static final String SYSTEM_INSTRUCTION =
            "You are a school timetable extraction assistant. Return ONLY valid JSON with a top-level 'rows' array. "
                    + "Normalize dayOfWeek to MONDAY, TUESDAY, WEDNESDAY, THURSDAY, or FRIDAY. Match period labels and times to the school's Bell Schedule.";

    private static String resolveMimeType(String lowerName, String contentType) {
        if (lowerName.endsWith(".pdf") || contentType.contains("pdf")) return "application/pdf";
        if (lowerName.endsWith(".png") || contentType.contains("png")) return "image/png";
        if (lowerName.endsWith(".webp") || contentType.contains("webp")) return "image/webp";
        return "image/jpeg";
    }

    private static String normalizeDay(String raw) {
        if (raw == null) return null;
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if (VALID_DAYS.contains(up)) return up;
        if (up.startsWith("MON")) return "MONDAY";
        if (up.startsWith("TUE")) return "TUESDAY";
        if (up.startsWith("WED")) return "WEDNESDAY";
        if (up.startsWith("THU")) return "THURSDAY";
        if (up.startsWith("FRI")) return "FRIDAY";
        return null;
    }

    private static String normalizeTime(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String s = raw.trim();
        if (s.length() == 4 && s.charAt(1) == ':') s = "0" + s;
        return s.length() >= 5 ? s.substring(0, 5) : null;
    }

    private static String normalizeToken(String raw) {
        if (raw == null) return "";
        return raw.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static String textOrNull(JsonNode node, String... keys) {
        for (String k : keys) {
            JsonNode child = node.path(k);
            if (!child.isMissingNode() && !child.isNull()) {
                String t = child.asText();
                if (t != null && !t.isBlank()) return t.trim();
            }
        }
        return null;
    }

    private static String getCol(List<String> cols, int idx) {
        return (idx >= 0 && idx < cols.size()) ? cols.get(idx) : null;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String safe(String s) {
        return s == null || s.isBlank() ? "(blank)" : s.trim();
    }

    private static String csvRow(String... cols) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < cols.length; i++) {
            if (i > 0) sb.append(',');
            String val = cols[i] != null ? cols[i] : "";
            if (val.contains(",") || val.contains("\"")) {
                sb.append('"').append(val.replace("\"", "\"\"")).append('"');
            } else {
                sb.append(val);
            }
        }
        return sb.append('\n').toString();
    }

    private record ExtractedRow(
            String day,
            String period,
            String startTime,
            String endTime,
            String className,
            String subjectName,
            String teacherName,
            String room
    ) {
    }
}
