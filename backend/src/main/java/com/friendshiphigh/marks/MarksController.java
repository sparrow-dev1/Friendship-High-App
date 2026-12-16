package com.friendshiphigh.marks;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.marks.dto.MarksDtos.AssessmentResponse;
import com.friendshiphigh.marks.dto.MarksDtos.BulkMarksRequest;
import com.friendshiphigh.marks.dto.MarksDtos.BulkMarksResponse;
import com.friendshiphigh.marks.dto.MarksDtos.CreateAssessmentRequest;
import com.friendshiphigh.marks.dto.MarksDtos.ReopenAssessmentRequest;
import com.friendshiphigh.marks.dto.MarksDtos.StudentMarkResponse;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCardResponse;
import com.friendshiphigh.marks.dto.MarksDtos.TermReportCommentResponse;
import com.friendshiphigh.marks.dto.MarksDtos.UpdateTermReportCommentRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/marks")
@RequiredArgsConstructor
public class MarksController {

    private static final String MARKS_ENTRY =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'DEPUTY_HEAD', 'HEAD')";
    private static final String MARKS_STAFF_READ =
            "hasAnyRole('TEACHER', 'HOD', 'SENIOR_MASTER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'HEAD', 'GOVERNMENT')";
    private static final String ASSESSMENT_APPROVE =
            "hasAnyRole('HOD', 'SENIOR_MASTER', 'DEPUTY_HEAD', 'HEAD')";
    private static final String ASSESSMENT_REOPEN =
            "hasAnyRole('HOD', 'SENIOR_MASTER', 'HEAD')";
    private static final String ASSESSMENT_PUBLISH =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'SENIOR_MASTER')";
    private static final String REPORT_CARD_READ = MARKS_STAFF_READ
            + " or (hasAnyRole('PARENT', 'STUDENT') and @marksAccessGuard.canViewEnrollment(#enrollmentId))";

    private final MarksService marksService;

    // ------------------------------------------------------------------ assessments

    @PostMapping("/assessments")
    @PreAuthorize(MARKS_ENTRY)
    public ResponseEntity<ApiResponse<AssessmentResponse>> createAssessment(
            @Valid @RequestBody CreateAssessmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Assessment created", marksService.createAssessment(request)));
    }

    @GetMapping("/assessments")
    @PreAuthorize(MARKS_STAFF_READ)
    public ResponseEntity<ApiResponse<List<AssessmentResponse>>> listAssessments(
            @RequestParam(required = false) Long termId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) AssessmentStatus status) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessments retrieved",
                marksService.listAssessments(termId, classId, subjectId, status)
        ));
    }

    @GetMapping("/assessments/{id}")
    @PreAuthorize(MARKS_STAFF_READ)
    public ResponseEntity<ApiResponse<AssessmentResponse>> getAssessment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Assessment retrieved", marksService.getAssessment(id)));
    }

    // ------------------------------------------------------------------ bulk mark grid

    @RequestMapping(
            value = {"/assessments/{id}/entries", "/assessments/{id}/marks"},
            method = {RequestMethod.POST, RequestMethod.PUT}
    )
    @PreAuthorize(MARKS_ENTRY)
    public ResponseEntity<ApiResponse<BulkMarksResponse>> saveBulkMarks(
            @PathVariable Long id,
            @Valid @RequestBody BulkMarksRequest request) {
        BulkMarksResponse result = marksService.saveBulkMarks(id, request);
        return ResponseEntity.ok(ApiResponse.ok(
                "Marks saved (" + result.createdCount() + " created, " + result.updatedCount() + " updated)",
                result
        ));
    }

    @GetMapping({"/assessments/{id}/entries", "/assessments/{id}/marks"})
    @PreAuthorize(MARKS_STAFF_READ)
    public ResponseEntity<ApiResponse<List<StudentMarkResponse>>> getAssessmentMarks(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment marks retrieved",
                marksService.getAssessmentMarks(id)
        ));
    }

    // ------------------------------------------------------------------ HOD & leadership workflow

    @PostMapping("/assessments/{id}/submit")
    @PreAuthorize(MARKS_ENTRY)
    public ResponseEntity<ApiResponse<AssessmentResponse>> submitAssessment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment submitted for HOD approval",
                marksService.submitAssessment(id)
        ));
    }

    @PostMapping("/assessments/{id}/approve")
    @PreAuthorize(ASSESSMENT_APPROVE)
    public ResponseEntity<ApiResponse<AssessmentResponse>> approveAssessment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment approved by HOD/Leadership",
                marksService.approveAssessment(id)
        ));
    }

    @PostMapping("/assessments/{id}/publish")
    @PreAuthorize(ASSESSMENT_PUBLISH)
    public ResponseEntity<ApiResponse<AssessmentResponse>> publishAssessment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment published to report cards",
                marksService.publishAssessment(id)
        ));
    }

    @PostMapping("/assessments/{id}/reopen")
    @PreAuthorize(ASSESSMENT_REOPEN)
    public ResponseEntity<ApiResponse<AssessmentResponse>> reopenAssessment(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) ReopenAssessmentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Assessment reopened to DRAFT",
                marksService.reopenAssessment(id, request)
        ));
    }

    // ------------------------------------------------------------------ term report cards

    @PutMapping("/report-cards/{enrollmentId}/comments")
    @PreAuthorize(MARKS_ENTRY)
    public ResponseEntity<ApiResponse<TermReportCommentResponse>> updateTermReportComment(
            @PathVariable Long enrollmentId,
            @Valid @RequestBody UpdateTermReportCommentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Term report card comments updated",
                marksService.updateTermReportComment(enrollmentId, request)
        ));
    }

    @GetMapping("/report-cards/{enrollmentId}")
    @PreAuthorize(REPORT_CARD_READ)
    public ResponseEntity<ApiResponse<TermReportCardResponse>> getTermReportCard(
            @PathVariable Long enrollmentId,
            @RequestParam(defaultValue = "false") boolean publishedOnly) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Term report card retrieved",
                marksService.getTermReportCard(enrollmentId, publishedOnly)
        ));
    }
}
