package com.friendshiphigh.teacher;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AnalyzeClassRequest;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.AnalyzeClassResponse;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.DraftCommentRequest;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.DraftCommentResponse;
import com.friendshiphigh.teacher.dto.TeacherMarksAiDtos.OcrScanResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/teacher/marks")
@RequiredArgsConstructor
public class TeacherMarksAiController {

    private static final String TEACHER_ROLES =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'HEAD')";

    private final TeacherMarksAiService teacherMarksAiService;

    @PostMapping(value = "/ocr-scan", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<OcrScanResponse>> scanMarkSheet(
            @RequestParam("classId") Long classId,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Mark sheet OCR draft ready for review",
                teacherMarksAiService.scanMarkSheet(classId, file, currentUser.getId())
        ));
    }

    @PostMapping("/draft-comment")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<DraftCommentResponse>> draftComment(
            @Valid @RequestBody DraftCommentRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Report card comment drafted",
                teacherMarksAiService.draftStudentComment(request, currentUser.getId())
        ));
    }

    @PostMapping("/analyze-class")
    @PreAuthorize(TEACHER_ROLES)
    public ResponseEntity<ApiResponse<AnalyzeClassResponse>> analyzeClass(
            @Valid @RequestBody AnalyzeClassRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Class marks analysis ready",
                teacherMarksAiService.analyzeClass(request, currentUser.getId())
        ));
    }
}
