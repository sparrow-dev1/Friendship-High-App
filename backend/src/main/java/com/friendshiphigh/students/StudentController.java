package com.friendshiphigh.students;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.students.dto.StudentDtos.GuardianRequest;
import com.friendshiphigh.students.dto.StudentDtos.GuardianResponse;
import com.friendshiphigh.students.dto.StudentDtos.NextStudentIdResponse;
import com.friendshiphigh.students.dto.StudentDtos.RegisterStudentRequest;
import com.friendshiphigh.students.dto.StudentDtos.StudentResponse;
import com.friendshiphigh.students.dto.StudentDtos.UpdateStudentRequest;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/students")
@RequiredArgsConstructor
public class StudentController {

    private static final String ADMIN_WRITE_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'RECEPTIONIST')";
    private static final String STAFF_READ_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY_HEAD', 'DEPUTY', 'SENIOR_MASTER', 'SENIOR_TEACHER', 'SENIOR_WOMAN', 'HOD', 'TEACHER', 'BURSAR', 'ACCOUNTANT', 'RECEPTIONIST')";

    private final StudentService studentService;

    @GetMapping("/next-id")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<NextStudentIdResponse>> previewNextStudentId(
            @RequestParam("classId") Long classId) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Next class-sequential Student ID generated",
                studentService.previewNextStudentId(classId)
        ));
    }

    @GetMapping
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<List<StudentResponse>>> listStudents(
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(ApiResponse.ok("Students retrieved", studentService.listStudents(status)));
    }

    @GetMapping("/{id}")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<StudentResponse>> getStudent(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Student retrieved", studentService.getStudentById(id)));
    }

    @GetMapping("/by-admission/{admissionNumber}")
    @PreAuthorize(STAFF_READ_ROLES)
    public ResponseEntity<ApiResponse<StudentResponse>> getByAdmissionNumber(
            @PathVariable String admissionNumber) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student retrieved",
                studentService.getStudentByAdmissionNumber(admissionNumber)
        ));
    }

    @PostMapping
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<StudentResponse>> registerStudent(
            @Valid @RequestBody RegisterStudentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Student registered successfully", studentService.registerStudent(request)));
    }

    @PutMapping("/{id}")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<StudentResponse>> updateStudent(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStudentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Student updated successfully",
                studentService.updateStudent(id, request)
        ));
    }

    @PostMapping("/{id}/guardians")
    @PreAuthorize(ADMIN_WRITE_ROLES)
    public ResponseEntity<ApiResponse<GuardianResponse>> addGuardian(
            @PathVariable Long id,
            @Valid @RequestBody GuardianRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Guardian added successfully", studentService.addGuardian(id, request)));
    }
}
