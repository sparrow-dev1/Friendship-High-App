package com.friendshiphigh.seniormaster;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.BulkConfirmTimetableRequest;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.BulkConfirmTimetableResponse;
import com.friendshiphigh.seniormaster.dto.TimetableUploadDtos.TimetableParsePreviewResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1/timetables")
@RequiredArgsConstructor
public class TimetableController {

    private static final String WRITE_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY', 'DEPUTY_HEAD', 'SENIOR_TEACHER', 'SENIOR_MASTER', 'SENIOR_WOMAN')";

    private final TimetableUploadService timetableUploadService;

    @GetMapping("/template")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<byte[]> downloadCsvTemplate() {
        String csv = timetableUploadService.generateCsvTemplate();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"timetable-template.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @PostMapping(value = "/parse", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<TimetableParsePreviewResponse>> parseTimetable(
            @RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable parsed for preview",
                timetableUploadService.parseForPreview(file)
        ));
    }

    @PostMapping("/bulk-confirm")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<BulkConfirmTimetableResponse>> bulkConfirmTimetable(
            @Valid @RequestBody BulkConfirmTimetableRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable confirmed and saved",
                timetableUploadService.bulkConfirm(request, currentUser.getId())
        ));
    }
}
