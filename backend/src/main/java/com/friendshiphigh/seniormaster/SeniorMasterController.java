package com.friendshiphigh.seniormaster;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.AssignSubjectTeacherRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ClassSubjectTeacherItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ExerciseProgressResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ExerciseTargetResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.ManagedClassItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.PublishTimetableRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.PublishTimetableResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TeacherOptionItem;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TimetableSlotResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.TimetableUploadPreviewResponse;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertClassRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertExerciseTargetRequest;
import com.friendshiphigh.seniormaster.dto.SeniorMasterDtos.UpsertTimetableSlotRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1/senior-master")
@RequiredArgsConstructor
public class SeniorMasterController {

    private static final String READ_ROLES =
            "hasAnyRole('SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'DEPUTY', 'HEAD')";
    private static final String WRITE_ROLES =
            "hasAnyRole('SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'DEPUTY_HEAD', 'DEPUTY', 'HEAD')";

    private final SeniorMasterService seniorMasterService;

    @GetMapping("/targets")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<List<ExerciseTargetResponse>>> listTargets() {
        return ResponseEntity.ok(ApiResponse.ok("Exercise targets retrieved", seniorMasterService.listTargets()));
    }

    @PostMapping("/targets")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ExerciseTargetResponse>> createTarget(
            @Valid @RequestBody UpsertExerciseTargetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Exercise target saved",
                        seniorMasterService.upsertTarget(null, request, currentUser.getId())
                ));
    }

    @PutMapping("/targets/{id}")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ExerciseTargetResponse>> updateTarget(
            @PathVariable Long id,
            @Valid @RequestBody UpsertExerciseTargetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Exercise target updated",
                seniorMasterService.upsertTarget(id, request, currentUser.getId())
        ));
    }

    @GetMapping("/timetable")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<List<TimetableSlotResponse>>> listTimetable(
            @RequestParam(required = false) Long classId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable slots retrieved",
                seniorMasterService.listTimetable(classId)
        ));
    }

    @PostMapping("/timetable")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<TimetableSlotResponse>> createTimetableSlot(
            @Valid @RequestBody UpsertTimetableSlotRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Timetable slot saved",
                        seniorMasterService.upsertTimetableSlot(null, request, currentUser.getId())
                ));
    }

    @PutMapping("/timetable/{id}")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<TimetableSlotResponse>> updateTimetableSlot(
            @PathVariable Long id,
            @Valid @RequestBody UpsertTimetableSlotRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable slot updated",
                seniorMasterService.upsertTimetableSlot(id, request, currentUser.getId())
        ));
    }

    @GetMapping("/teachers")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<List<TeacherOptionItem>>> listTeachers() {
        return ResponseEntity.ok(ApiResponse.ok("Active teachers retrieved", seniorMasterService.listActiveTeachers()));
    }

    @GetMapping("/progress")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<ExerciseProgressResponse>> getProgress(
            @RequestParam(defaultValue = "WEEKLY") String period) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Exercise progress retrieved",
                seniorMasterService.getExerciseProgress(period)
        ));
    }

    // --------------------------------------------------------- Timetable Document Upload & Publish

    @PostMapping(value = "/timetable/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<TimetableUploadPreviewResponse>> uploadTimetableDocument(
            @RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable document parsed for preview",
                seniorMasterService.previewTimetableUpload(file)
        ));
    }

    @PostMapping("/timetable/publish")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<PublishTimetableResponse>> publishTimetable(
            @Valid @RequestBody PublishTimetableRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Timetable published",
                seniorMasterService.publishUploadedTimetable(request, currentUser.getId())
        ));
    }

    // --------------------------------------------------------- Unified Class & Teacher Management

    @GetMapping("/classes")
    @PreAuthorize(READ_ROLES)
    public ResponseEntity<ApiResponse<List<ManagedClassItem>>> listManagedClasses() {
        return ResponseEntity.ok(ApiResponse.ok(
                "Classes retrieved",
                seniorMasterService.listManagedClasses()
        ));
    }

    @PostMapping("/classes")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ManagedClassItem>> createClass(
            @Valid @RequestBody UpsertClassRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                "Class created",
                seniorMasterService.upsertClass(null, request, currentUser.getId())
        ));
    }

    @PutMapping("/classes/{id}")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ManagedClassItem>> updateClass(
            @PathVariable Long id,
            @Valid @RequestBody UpsertClassRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Class updated",
                seniorMasterService.upsertClass(id, request, currentUser.getId())
        ));
    }

    @PostMapping("/classes/{id}/subject-teachers")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<ClassSubjectTeacherItem>> assignSubjectTeacher(
            @PathVariable Long id,
            @Valid @RequestBody AssignSubjectTeacherRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Subject teacher assigned",
                seniorMasterService.assignSubjectTeacher(id, request, currentUser.getId())
        ));
    }

    @DeleteMapping("/classes/{classId}/subject-teachers/{allocationId}")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<Void>> removeSubjectTeacher(
            @PathVariable Long classId,
            @PathVariable Long allocationId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        seniorMasterService.removeSubjectTeacher(classId, allocationId, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.ok("Subject teacher removed", null));
    }
}
