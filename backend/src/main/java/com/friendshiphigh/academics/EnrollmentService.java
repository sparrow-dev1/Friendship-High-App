package com.friendshiphigh.academics;

import com.friendshiphigh.academics.dto.AcademicsDtos.CreateEnrollmentRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.EnrollmentResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermRolloverRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermRolloverResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TransferEnrollmentRequest;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class EnrollmentService {

    private final EnrollmentRepository enrollmentRepository;
    private final StudentRepository studentRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final AuditService auditService;

    @Transactional
    public EnrollmentResponse enrollStudent(CreateEnrollmentRequest request) {
        Student student = studentRepository.findById(request.studentId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + request.studentId()));

        Term term = resolveTerm(request.termId());
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));

        if (!schoolClass.isActive()) {
            throw new BadRequestException("Cannot enroll student into an inactive class: " + schoolClass.getDisplayName());
        }

        if (enrollmentRepository.existsByStudentIdAndTermId(student.getId(), term.getId())) {
            throw new ConflictException("Student " + student.getAdmissionNumber()
                    + " is already enrolled for " + term.getName() + " (" + term.getAcademicYear().getYearName() + ")");
        }

        Enrollment saved = enrollmentRepository.save(Enrollment.builder()
                .student(student)
                .academicYear(term.getAcademicYear())
                .term(term)
                .schoolClass(schoolClass)
                .status("ENROLLED")
                .enrolledDate(LocalDate.now())
                .remarks(request.remarks())
                .build());

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("studentId", student.getId());
        auditDetails.put("admissionNumber", student.getAdmissionNumber());
        auditDetails.put("termId", term.getId());
        auditDetails.put("termName", term.getName());
        auditDetails.put("academicYear", term.getAcademicYear().getYearName());
        auditDetails.put("classId", schoolClass.getId());
        auditDetails.put("classDisplayName", schoolClass.getDisplayName());
        auditService.log("STUDENT_ENROLLED", "enrollments", String.valueOf(saved.getId()), auditDetails);

        return toResponse(saved);
    }

    @Transactional
    public EnrollmentResponse transferStudent(Long enrollmentId, TransferEnrollmentRequest request) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));

        SchoolClass targetClass = schoolClassRepository.findById(request.targetClassId())
                .orElseThrow(() -> new ResourceNotFoundException("Target class not found: " + request.targetClassId()));

        if (!targetClass.isActive()) {
            throw new BadRequestException("Cannot transfer student to an inactive class: " + targetClass.getDisplayName());
        }

        SchoolClass previousClass = enrollment.getSchoolClass();
        if (previousClass.getId().equals(targetClass.getId())) {
            throw new BadRequestException("Student is already in class: " + targetClass.getDisplayName());
        }

        enrollment.setSchoolClass(targetClass);
        if (request.remarks() != null && !request.remarks().isBlank()) {
            enrollment.setRemarks(request.remarks());
        }
        Enrollment saved = enrollmentRepository.save(enrollment);

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("studentId", saved.getStudent().getId());
        auditDetails.put("admissionNumber", saved.getStudent().getAdmissionNumber());
        auditDetails.put("termId", saved.getTerm().getId());
        auditDetails.put("fromClassId", previousClass.getId());
        auditDetails.put("fromClassName", previousClass.getDisplayName());
        auditDetails.put("toClassId", targetClass.getId());
        auditDetails.put("toClassName", targetClass.getDisplayName());
        if (request.remarks() != null) {
            auditDetails.put("remarks", request.remarks());
        }
        auditService.log("STUDENT_TRANSFERRED", "enrollments", String.valueOf(saved.getId()), auditDetails);

        return toResponse(saved);
    }

    @Transactional
    public TermRolloverResponse rolloverTerm(TermRolloverRequest request) {
        if (request.sourceTermId().equals(request.targetTermId())) {
            throw new BadRequestException("Source term and target term must be different");
        }

        Term sourceTerm = termRepository.findWithYearById(request.sourceTermId())
                .orElseThrow(() -> new ResourceNotFoundException("Source term not found: " + request.sourceTermId()));
        Term targetTerm = termRepository.findWithYearById(request.targetTermId())
                .orElseThrow(() -> new ResourceNotFoundException("Target term not found: " + request.targetTermId()));

        SchoolClass overrideTargetClass = null;
        if (request.targetClassId() != null) {
            overrideTargetClass = schoolClassRepository.findById(request.targetClassId())
                    .orElseThrow(() -> new ResourceNotFoundException("Target class not found: " + request.targetClassId()));
            if (!overrideTargetClass.isActive()) {
                throw new BadRequestException("Target class is inactive: " + overrideTargetClass.getDisplayName());
            }
        }

        List<Enrollment> sourceEnrollments;
        if (request.studentIds() != null && !request.studentIds().isEmpty()) {
            sourceEnrollments = enrollmentRepository.findByTermIdAndStudentIdIn(
                    sourceTerm.getId(), request.studentIds());
        } else if (request.sourceClassId() != null) {
            sourceEnrollments = enrollmentRepository
                    .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                            sourceTerm.getId(), request.sourceClassId());
        } else {
            sourceEnrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(
                            sourceTerm.getId());
        }

        List<EnrollmentResponse> createdResponses = new ArrayList<>();
        int skippedCount = 0;

        for (Enrollment source : sourceEnrollments) {
            Student student = source.getStudent();
            if (!"ACTIVE".equalsIgnoreCase(student.getStatus())) {
                continue;
            }
            if (enrollmentRepository.existsByStudentIdAndTermId(student.getId(), targetTerm.getId())) {
                skippedCount++;
                continue;
            }

            SchoolClass destinationClass = (overrideTargetClass != null)
                    ? overrideTargetClass
                    : source.getSchoolClass();

            Enrollment newEnrollment = enrollmentRepository.save(Enrollment.builder()
                    .student(student)
                    .academicYear(targetTerm.getAcademicYear())
                    .term(targetTerm)
                    .schoolClass(destinationClass)
                    .status("ENROLLED")
                    .enrolledDate(LocalDate.now())
                    .remarks(request.remarks() != null
                            ? request.remarks()
                            : "Rolled over from " + sourceTerm.getName() + " " + sourceTerm.getAcademicYear().getYearName())
                    .build());

            Map<String, Object> auditDetails = new LinkedHashMap<>();
            auditDetails.put("studentId", student.getId());
            auditDetails.put("admissionNumber", student.getAdmissionNumber());
            auditDetails.put("sourceTermId", sourceTerm.getId());
            auditDetails.put("targetTermId", targetTerm.getId());
            auditDetails.put("targetTermName", targetTerm.getName());
            auditDetails.put("classId", destinationClass.getId());
            auditDetails.put("classDisplayName", destinationClass.getDisplayName());
            auditService.log("STUDENT_ENROLLED", "enrollments", String.valueOf(newEnrollment.getId()), auditDetails);

            createdResponses.add(toResponse(newEnrollment));
        }

        return new TermRolloverResponse(
                sourceTerm.getId(),
                targetTerm.getId(),
                createdResponses.size(),
                skippedCount,
                createdResponses
        );
    }

    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getRoster(Long termId, Long classId) {
        Term term = resolveTerm(termId);
        List<Enrollment> enrollments = (classId != null)
                ? enrollmentRepository.findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                        term.getId(), classId)
                : enrollmentRepository.findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(
                        term.getId());
        return enrollments.stream()
                .filter(e -> "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getStudentEnrollmentHistory(Long studentId) {
        if (!studentRepository.existsById(studentId)) {
            throw new ResourceNotFoundException("Student not found: " + studentId);
        }
        return enrollmentRepository.findByStudentIdOrderByEnrolledDateDesc(studentId).stream()
                .map(this::toResponse)
                .toList();
    }

    private Term resolveTerm(Long termId) {
        if (termId != null) {
            return termRepository.findWithYearById(termId)
                    .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + termId));
        }
        return termRepository.findByCurrentTrue()
                .orElseThrow(() -> new ResourceNotFoundException("No current active term configured"));
    }

    public EnrollmentResponse toResponse(Enrollment e) {
        Student s = e.getStudent();
        String fullName = (s.getMiddleName() != null && !s.getMiddleName().isBlank())
                ? s.getFirstName() + " " + s.getMiddleName() + " " + s.getLastName()
                : s.getFirstName() + " " + s.getLastName();

        return new EnrollmentResponse(
                e.getId(),
                s.getId(),
                s.getAdmissionNumber(),
                fullName,
                e.getAcademicYear().getId(),
                e.getAcademicYear().getYearName(),
                e.getTerm().getId(),
                e.getTerm().getName(),
                e.getSchoolClass().getId(),
                e.getSchoolClass().getDisplayName(),
                e.getStatus(),
                e.getEnrolledDate(),
                e.getRemarks()
        );
    }
}
