package com.friendshiphigh.ai;

import com.friendshiphigh.ai.dto.AiDtos.ChatRequest;
import com.friendshiphigh.ai.dto.AiDtos.ChatResponse;
import com.friendshiphigh.ai.dto.AiDtos.DepositSlipOcrResponse;
import com.friendshiphigh.ai.dto.AiDtos.DraftReportCommentRequest;
import com.friendshiphigh.ai.dto.AiDtos.DraftReportCommentResponse;
import com.friendshiphigh.ai.dto.AiDtos.EnrolmentFormOcrResponse;
import com.friendshiphigh.ai.dto.AiDtos.MarkSheetOcrResponse;
import com.friendshiphigh.common.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/ai")
@RequiredArgsConstructor
public class AiController {

    private static final String DEPOSIT_SLIP_OCR_ROLES =
            "hasAnyRole('BURSAR', 'ACCOUNTS_CLERK', 'HEAD', 'DEPUTY_HEAD')";
    private static final String ENROLMENT_FORM_OCR_ROLES =
            "hasAnyRole('RECEPTIONIST', 'HEAD', 'DEPUTY_HEAD', 'SENIOR_MASTER')";
    private static final String ACADEMIC_AI_ROLES =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'DEPUTY_HEAD', 'HEAD')";

    private final AiAssistantService aiAssistantService;

    @PostMapping("/chat")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ChatResponse>> chat(
            @Valid @RequestBody ChatRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "AI assistant response generated",
                aiAssistantService.chat(request.message(), authentication)
        ));
    }

    @PostMapping(value = "/chat/with-document", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('HEAD', 'DEPUTY_HEAD')")
    public ResponseEntity<ApiResponse<ChatResponse>> chatWithDocument(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "message", required = false) String message,
            @RequestParam(value = "folderName", required = false) String folderName,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Document filed via AI assistant",
                aiAssistantService.chatWithDocument(message, file, folderName, authentication)
        ));
    }

    @PostMapping(value = "/ocr/deposit-slip", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(DEPOSIT_SLIP_OCR_ROLES)
    public ResponseEntity<ApiResponse<DepositSlipOcrResponse>> extractDepositSlip(
            @RequestParam("file") MultipartFile file,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Deposit slip OCR draft extracted",
                aiAssistantService.extractDepositSlip(file, authentication)
        ));
    }

    @PostMapping(value = "/ocr/enrolment-form", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(ENROLMENT_FORM_OCR_ROLES)
    public ResponseEntity<ApiResponse<EnrolmentFormOcrResponse>> extractEnrolmentForm(
            @RequestParam("file") MultipartFile file,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student enrolment form OCR draft extracted",
                aiAssistantService.extractEnrolmentForm(file, authentication)
        ));
    }

    @PostMapping(value = "/ocr/mark-sheet", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(ACADEMIC_AI_ROLES)
    public ResponseEntity<ApiResponse<MarkSheetOcrResponse>> extractMarkSheet(
            @RequestParam("file") MultipartFile file,
            @RequestParam("assessmentId") Long assessmentId,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Mark sheet OCR draft extracted",
                aiAssistantService.extractMarkSheet(file, assessmentId, authentication)
        ));
    }

    @PostMapping("/report-comments/draft")
    @PreAuthorize(ACADEMIC_AI_ROLES)
    public ResponseEntity<ApiResponse<DraftReportCommentResponse>> draftReportComments(
            @Valid @RequestBody DraftReportCommentRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Report card comment draft generated",
                aiAssistantService.draftReportComments(request.enrollmentId(), request.tone(), authentication)
        ));
    }
}
