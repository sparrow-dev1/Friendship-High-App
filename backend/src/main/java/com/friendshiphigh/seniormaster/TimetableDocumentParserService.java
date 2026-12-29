package com.friendshiphigh.seniormaster;

import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.Subject;
import com.friendshiphigh.ai.GeminiClientService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ParsedTimetableEntry;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TimetableUploadPreviewResponse;
import com.friendshiphigh.users.User;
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
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Parses uploaded timetable documents (PDF, DOCX, XLSX, CSV, or images) into structured
 * preview entries matched against the school's active classes, subjects, and teachers.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TimetableDocumentParserService {

    private static final Set<String> VALID_DAYS = Set.of(
            "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"
    );

    private final GeminiClientService geminiClientService;
    private final ObjectMapper objectMapper;

    public TimetableUploadPreviewResponse parseDocument(
            MultipartFile file,
            List<SchoolClass> classes,
            List<Subject> subjects,
            List<User> teachers) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please attach a timetable file (PDF, DOCX, XLSX, CSV, or image).");
        }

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
        List<RawSlot> rawSlots = new ArrayList<>();

        if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")
                || contentType.contains("spreadsheet") || contentType.contains("excel")) {
            String extracted = extractExcelText(bytes);
            rawSlots = parseFromText(extracted, classes, subjects, teachers, warnings);
        } else if (lowerName.endsWith(".docx") || contentType.contains("wordprocessingml")) {
            String extracted = extractDocxText(bytes);
            rawSlots = parseFromText(extracted, classes, subjects, teachers, warnings);
        } else if (lowerName.endsWith(".csv") || lowerName.endsWith(".txt") || contentType.startsWith("text/")) {
            String extracted = new String(bytes, StandardCharsets.UTF_8);
            rawSlots = parseFromText(extracted, classes, subjects, teachers, warnings);
        } else if (lowerName.endsWith(".pdf") || contentType.contains("pdf")
                || contentType.startsWith("image/")
                || lowerName.endsWith(".png") || lowerName.endsWith(".jpg")
                || lowerName.endsWith(".jpeg") || lowerName.endsWith(".webp")) {
            String mime = resolveMimeType(lowerName, contentType);
            rawSlots = parseBinaryWithGemini(bytes, mime, classes, subjects, teachers, warnings);
        } else {
            throw new BadRequestException(
                    "Unsupported file type. Upload a PDF, Word (.docx), Excel (.xlsx), CSV, or image timetable.");
        }

        List<ParsedTimetableEntry> entries = new ArrayList<>();
        int matchedCount = 0;

        for (RawSlot raw : rawSlots) {
            String day = normalizeDay(raw.dayOfWeek);
            int period = raw.periodNumber;
            if (day == null || period < 1 || period > 9) {
                continue;
            }

            SchoolClass matchedClass = matchClass(raw.className, classes);
            Subject matchedSubject = matchSubject(raw.subjectName, subjects);
            User matchedTeacher = matchTeacher(raw.teacherName, teachers);

            List<String> itemWarnings = new ArrayList<>();
            if (matchedClass == null) {
                itemWarnings.add("Unmatched class: " + safe(raw.className));
            }
            if (matchedSubject == null) {
                itemWarnings.add("Unmatched subject: " + safe(raw.subjectName));
            }
            if (raw.teacherName != null && !raw.teacherName.isBlank() && matchedTeacher == null) {
                itemWarnings.add("Unmatched teacher: " + raw.teacherName);
            }

            boolean matched = matchedClass != null && matchedSubject != null;
            if (matched) {
                matchedCount++;
            }

            entries.add(new ParsedTimetableEntry(
                    matchedClass != null ? matchedClass.getId() : null,
                    matchedClass != null ? matchedClass.getDisplayName() : safe(raw.className),
                    matchedSubject != null ? matchedSubject.getId() : null,
                    matchedSubject != null ? matchedSubject.getName() : safe(raw.subjectName),
                    null,
                    null,
                    matchedTeacher != null ? matchedTeacher.getId() : null,
                    matchedTeacher != null ? matchedTeacher.getFullName() : (raw.teacherName != null && !raw.teacherName.isBlank() ? raw.teacherName : "Unassigned"),
                    day,
                    period,
                    raw.room != null && !raw.room.isBlank() ? raw.room.trim() : null,
                    matched,
                    itemWarnings.isEmpty() ? null : String.join("; ", itemWarnings)
            ));
        }

        if (entries.isEmpty() && warnings.isEmpty()) {
            warnings.add("No timetable slots could be detected in '" + fileName + "'. Check the document layout or use Add Slot manually.");
        }

        return new TimetableUploadPreviewResponse(
                fileName,
                entries.size(),
                matchedCount,
                warnings,
                entries
        );
    }

    private List<RawSlot> parseFromText(
            String text,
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
                String prompt = buildPrompt(classes, subjects, teachers)
                        + "\n\nTIMETABLE DOCUMENT CONTENT:\n"
                        + (text.length() > 24000 ? text.substring(0, 24000) : text);
                String rawJson = geminiClientService.generateText(SYSTEM_INSTRUCTION, prompt);
                List<RawSlot> parsed = parseJsonSlots(rawJson);
                if (!parsed.isEmpty()) {
                    return parsed;
                }
            } catch (Exception ex) {
                log.warn("Gemini text timetable parse failed, falling back to tabular parser: {}", ex.getMessage());
                warnings.add("AI parser unavailable; used built-in tabular parser.");
            }
        }

        return parseTabularHeuristic(text);
    }

    private List<RawSlot> parseBinaryWithGemini(
            byte[] bytes,
            String mimeType,
            List<SchoolClass> classes,
            List<Subject> subjects,
            List<User> teachers,
            List<String> warnings) {
        if (!geminiClientService.isConfigured()) {
            warnings.add("GEMINI_API_KEY is not configured. Configure Gemini to parse PDF/image timetables, or upload an Excel (.xlsx) / Word (.docx) timetable.");
            return List.of();
        }

        try {
            JsonNode root = geminiClientService.generateJsonFromImage(
                    SYSTEM_INSTRUCTION,
                    buildPrompt(classes, subjects, teachers),
                    bytes,
                    mimeType
            );
            return extractSlotsFromJsonNode(root);
        } catch (Exception ex) {
            log.warn("Gemini multimodal timetable parse failed: {}", ex.getMessage());
            warnings.add("Unable to parse PDF/image timetable with AI: " + ex.getMessage());
            return List.of();
        }
    }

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
                String t = p.getText();
                if (t != null && !t.isBlank()) {
                    sb.append(t.trim()).append("\n");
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
            throw new BadRequestException("Unable to read Word (.docx) file: " + ex.getMessage());
        }
        return sb.toString();
    }

    /**
     * Fallback row parser for tabular lines like:
     * Class | Day | Period | Subject | Teacher | Room
     * (works with pipe, comma, or tab delimiters when Gemini is not configured).
     */
    private List<RawSlot> parseTabularHeuristic(String text) {
        List<RawSlot> out = new ArrayList<>();
        String[] lines = text.split("\\r?\\n");
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("===")) continue;
            String[] parts = trimmed.contains("|")
                    ? trimmed.split("\\|")
                    : trimmed.contains("\t")
                            ? trimmed.split("\\t")
                            : trimmed.split(",");
            if (parts.length < 4) continue;

            String col0 = parts[0].trim();
            String col1 = parts[1].trim();
            String col2 = parts[2].trim();
            String col3 = parts[3].trim();
            String col4 = parts.length > 4 ? parts[4].trim() : null;
            String col5 = parts.length > 5 ? parts[5].trim() : null;

            String day = normalizeDay(col1);
            int period = parsePeriodNumber(col2);
            if (day != null && period >= 1 && period <= 9 && !col0.isBlank() && !col3.isBlank()) {
                out.add(new RawSlot(col0, day, period, col3, col4, col5));
            }
        }
        return out;
    }

    private List<RawSlot> parseJsonSlots(String rawText) {
        String cleaned = rawText.trim();
        if (cleaned.startsWith("```")) {
            int idx = cleaned.indexOf('\n');
            if (idx > 0) cleaned = cleaned.substring(idx + 1);
            if (cleaned.endsWith("```")) cleaned = cleaned.substring(0, cleaned.length() - 3);
        }
        try {
            JsonNode root = objectMapper.readTree(cleaned.trim());
            return extractSlotsFromJsonNode(root);
        } catch (Exception ex) {
            log.warn("Failed to parse JSON timetable output: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<RawSlot> extractSlotsFromJsonNode(JsonNode root) {
        JsonNode array = root.isArray() ? root : root.path("entries");
        if (!array.isArray()) {
            array = root.path("slots");
        }
        if (!array.isArray()) {
            return List.of();
        }
        List<RawSlot> list = new ArrayList<>();
        for (JsonNode node : array) {
            String className = node.path("className").asText("").trim();
            String day = node.path("dayOfWeek").asText("").trim();
            int period = node.path("periodNumber").asInt(0);
            if (period == 0) {
                period = parsePeriodNumber(node.path("period").asText(""));
            }
            String subjectName = node.path("subjectName").asText("").trim();
            if (subjectName.isEmpty()) {
                subjectName = node.path("subject").asText("").trim();
            }
            String teacherName = node.path("teacherName").asText("").trim();
            if (teacherName.isEmpty()) {
                teacherName = node.path("teacher").asText("").trim();
            }
            String room = node.path("room").asText("").trim();
            if (!className.isEmpty() && !subjectName.isEmpty()) {
                list.add(new RawSlot(className, day, period, subjectName, teacherName, room));
            }
        }
        return list;
    }

    private static final String SYSTEM_INSTRUCTION = """
            You are a school timetable parser for Friendship High School (Zimbabwe).
            Extract every scheduled lesson slot from the provided timetable document.
            Return ONLY valid JSON with shape:
            {"entries":[{"className":"Form 1A","dayOfWeek":"MONDAY","periodNumber":1,"subjectName":"Mathematics","teacherName":"Mr Moyo","room":"Room 4"}]}
            Rules:
            - dayOfWeek MUST be MONDAY, TUESDAY, WEDNESDAY, THURSDAY, or FRIDAY.
            - periodNumber MUST be an integer from 1 to 9 (ignore BREAK / LUNCH / ASSEMBLY rows).
            - Match className, subjectName, and teacherName to the school's known lists whenever possible.
            - If teacher or room is not shown, use empty string "".
            """;

    private String buildPrompt(List<SchoolClass> classes, List<Subject> subjects, List<User> teachers) {
        String classList = classes.stream().map(SchoolClass::getDisplayName).collect(Collectors.joining(", "));
        String subjectList = subjects.stream()
                .map(s -> s.getName() + " (" + s.getCode() + ")")
                .collect(Collectors.joining(", "));
        String teacherList = teachers.stream().map(User::getFullName).collect(Collectors.joining(", "));
        return "Known Classes: [" + classList + "]\n"
                + "Known Subjects: [" + subjectList + "]\n"
                + "Known Teachers: [" + teacherList + "]\n"
                + "Parse all timetable entries and return JSON.";
    }

    private static SchoolClass matchClass(String raw, List<SchoolClass> classes) {
        if (raw == null || raw.isBlank()) return null;
        String needle = normalizeKey(raw);
        for (SchoolClass c : classes) {
            if (normalizeKey(c.getDisplayName()).equals(needle)) return c;
        }
        for (SchoolClass c : classes) {
            String cand = normalizeKey(c.getDisplayName());
            if (cand.contains(needle) || needle.contains(cand)) return c;
        }
        return null;
    }

    private static Subject matchSubject(String raw, List<Subject> subjects) {
        if (raw == null || raw.isBlank()) return null;
        String needle = normalizeKey(raw);
        for (Subject s : subjects) {
            if (normalizeKey(s.getCode()).equals(needle) || normalizeKey(s.getName()).equals(needle)) {
                return s;
            }
        }
        for (Subject s : subjects) {
            String nameKey = normalizeKey(s.getName());
            String codeKey = normalizeKey(s.getCode());
            if ((!codeKey.isEmpty() && needle.contains(codeKey))
                    || (!nameKey.isEmpty() && (nameKey.contains(needle) || needle.contains(nameKey)))) {
                return s;
            }
        }
        return null;
    }

    private static User matchTeacher(String raw, List<User> teachers) {
        if (raw == null || raw.isBlank()) return null;
        String needle = normalizeKey(raw);
        for (User t : teachers) {
            if (normalizeKey(t.getFullName()).equals(needle)) return t;
        }
        for (User t : teachers) {
            String fullKey = normalizeKey(t.getFullName());
            if (fullKey.contains(needle) || needle.contains(fullKey)) return t;
        }
        // Try matching surname
        String[] tokens = raw.trim().toLowerCase(Locale.ROOT).split("\\s+");
        String surname = tokens[tokens.length - 1].replaceAll("[^a-z0-9]", "");
        if (surname.length() >= 3) {
            for (User t : teachers) {
                if (normalizeKey(t.getFullName()).contains(surname)) return t;
            }
        }
        return null;
    }

    private static String normalizeDay(String raw) {
        if (raw == null) return null;
        String u = raw.trim().toUpperCase(Locale.ROOT);
        if (VALID_DAYS.contains(u)) return u;
        if (u.startsWith("MON")) return "MONDAY";
        if (u.startsWith("TUE")) return "TUESDAY";
        if (u.startsWith("WED")) return "WEDNESDAY";
        if (u.startsWith("THU")) return "THURSDAY";
        if (u.startsWith("FRI")) return "FRIDAY";
        return null;
    }

    private static int parsePeriodNumber(String raw) {
        if (raw == null) return 0;
        String digits = raw.replaceAll("[^0-9]", "");
        if (digits.isEmpty()) return 0;
        try {
            return Integer.parseInt(digits);
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    private static String normalizeKey(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static String resolveMimeType(String lowerName, String contentType) {
        if (lowerName.endsWith(".pdf") || contentType.contains("pdf")) return "application/pdf";
        if (lowerName.endsWith(".png") || contentType.contains("png")) return "image/png";
        if (lowerName.endsWith(".webp") || contentType.contains("webp")) return "image/webp";
        return "image/jpeg";
    }

    private static String safe(String s) {
        return s == null ? "" : s.trim();
    }

    private record RawSlot(
            String className,
            String dayOfWeek,
            int periodNumber,
            String subjectName,
            String teacherName,
            String room
    ) {
    }
}
