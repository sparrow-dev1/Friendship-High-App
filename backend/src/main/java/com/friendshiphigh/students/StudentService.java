package com.friendshiphigh.students;

import com.friendshiphigh.academics.EnrollmentService;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateEnrollmentRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.EnrollmentResponse;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.parents.Parent;
import com.friendshiphigh.parents.ParentRepository;
import com.friendshiphigh.students.dto.StudentDtos.GuardianRequest;
import com.friendshiphigh.students.dto.StudentDtos.GuardianResponse;
import com.friendshiphigh.students.dto.StudentDtos.RegisterStudentRequest;
import com.friendshiphigh.students.dto.StudentDtos.StudentResponse;
import com.friendshiphigh.students.dto.StudentDtos.UpdateStudentRequest;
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
public class StudentService {

    private final StudentRepository studentRepository;
    private final ParentRepository parentRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final EnrollmentService enrollmentService;
    private final AuditService auditService;

    @Transactional
    public StudentResponse registerStudent(RegisterStudentRequest request) {
        LocalDate admissionDate = request.admissionDate() != null ? request.admissionDate() : LocalDate.now();
        String admissionNumber = generateNextAdmissionNumber(admissionDate.getYear());

        Student student = studentRepository.save(Student.builder()
                .admissionNumber(admissionNumber)
                .firstName(request.firstName().trim())
                .lastName(request.lastName().trim())
                .middleName(trimOrNull(request.middleName()))
                .dateOfBirth(request.dateOfBirth())
                .gender(trimOrNull(request.gender()))
                .nationalId(trimOrNull(request.nationalId()))
                .address(trimOrNull(request.address()))
                .medicalNotes(trimOrNull(request.medicalNotes()))
                .status("ACTIVE")
                .admissionDate(admissionDate)
                .build());

        List<GuardianResponse> guardianResponses = new ArrayList<>();
        if (request.primaryGuardian() != null) {
            GuardianResponse guardianResponse = linkGuardian(student, request.primaryGuardian(), true);
            guardianResponses.add(guardianResponse);
        }

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("admissionNumber", student.getAdmissionNumber());
        auditDetails.put("firstName", student.getFirstName());
        auditDetails.put("lastName", student.getLastName());
        auditDetails.put("admissionDate", student.getAdmissionDate().toString());
        if (!guardianResponses.isEmpty()) {
            auditDetails.put("primaryGuardianPhone", guardianResponses.get(0).phonePrimary());
        }
        auditService.log("STUDENT_REGISTERED", "students", String.valueOf(student.getId()), auditDetails);

        EnrollmentResponse initialEnrollment = null;
        if (request.initialClassId() != null) {
            initialEnrollment = enrollmentService.enrollStudent(new CreateEnrollmentRequest(
                    student.getId(),
                    request.initialClassId(),
                    request.initialTermId(),
                    request.enrollmentRemarks()
            ));
        }

        return toResponse(student, guardianResponses, initialEnrollment);
    }

    @Transactional(readOnly = true)
    public List<StudentResponse> listStudents(String status) {
        List<Student> students = (status != null && !status.isBlank())
                ? studentRepository.findByStatusOrderByLastNameAscFirstNameAsc(status.trim().toUpperCase())
                : studentRepository.findAllByOrderByCreatedAtDesc();

        return students.stream()
                .map(s -> toResponse(s, mapGuardians(s), null))
                .toList();
    }

    @Transactional(readOnly = true)
    public StudentResponse getStudentById(Long id) {
        Student student = studentRepository.findWithGuardiansById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + id));
        return toResponse(student, mapGuardians(student), null);
    }

    @Transactional(readOnly = true)
    public StudentResponse getStudentByAdmissionNumber(String admissionNumber) {
        Student student = studentRepository.findWithGuardiansByAdmissionNumber(admissionNumber)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + admissionNumber));
        return toResponse(student, mapGuardians(student), null);
    }

    @Transactional
    public StudentResponse updateStudent(Long id, UpdateStudentRequest request) {
        Student student = studentRepository.findWithGuardiansById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + id));

        student.setFirstName(request.firstName().trim());
        student.setLastName(request.lastName().trim());
        student.setMiddleName(trimOrNull(request.middleName()));
        student.setDateOfBirth(request.dateOfBirth());
        student.setGender(trimOrNull(request.gender()));
        student.setNationalId(trimOrNull(request.nationalId()));
        student.setAddress(trimOrNull(request.address()));
        student.setMedicalNotes(trimOrNull(request.medicalNotes()));
        if (request.status() != null && !request.status().isBlank()) {
            student.setStatus(request.status().trim().toUpperCase());
        }

        Student saved = studentRepository.save(student);
        return toResponse(saved, mapGuardians(saved), null);
    }

    @Transactional
    public GuardianResponse addGuardian(Long studentId, GuardianRequest request) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));
        return linkGuardian(student, request, Boolean.TRUE.equals(request.primaryContact()));
    }

    private GuardianResponse linkGuardian(Student student, GuardianRequest request, boolean defaultPrimary) {
        Parent parent = parentRepository.save(Parent.builder()
                .firstName(request.firstName().trim())
                .lastName(request.lastName().trim())
                .phonePrimary(request.phonePrimary().trim())
                .phoneSecondary(trimOrNull(request.phoneSecondary()))
                .email(trimOrNull(request.email()))
                .nationalId(trimOrNull(request.nationalId()))
                .address(trimOrNull(request.address()))
                .occupation(trimOrNull(request.occupation()))
                .build());

        boolean isPrimary = request.primaryContact() != null ? request.primaryContact() : defaultPrimary;

        StudentGuardian link = studentGuardianRepository.save(StudentGuardian.builder()
                .id(new StudentGuardianId(student.getId(), parent.getId()))
                .student(student)
                .parent(parent)
                .relationship(request.relationship().trim().toUpperCase())
                .primaryContact(isPrimary)
                .build());

        return new GuardianResponse(
                parent.getId(),
                parent.getFirstName(),
                parent.getLastName(),
                parent.getPhonePrimary(),
                parent.getPhoneSecondary(),
                parent.getEmail(),
                parent.getOccupation(),
                link.getRelationship(),
                link.isPrimaryContact()
        );
    }

    private String generateNextAdmissionNumber(int year) {
        String prefix = "FH-" + year + "-";
        int nextSequence = studentRepository
                .findTopByAdmissionNumberStartingWithOrderByAdmissionNumberDesc(prefix)
                .map(Student::getAdmissionNumber)
                .map(num -> num.substring(prefix.length()))
                .map(seq -> {
                    try {
                        return Integer.parseInt(seq) + 1;
                    } catch (NumberFormatException ex) {
                        return 1;
                    }
                })
                .orElse(1);

        return String.format("%s%04d", prefix, nextSequence);
    }

    private List<GuardianResponse> mapGuardians(Student student) {
        return student.getGuardians().stream()
                .map(g -> new GuardianResponse(
                        g.getParent().getId(),
                        g.getParent().getFirstName(),
                        g.getParent().getLastName(),
                        g.getParent().getPhonePrimary(),
                        g.getParent().getPhoneSecondary(),
                        g.getParent().getEmail(),
                        g.getParent().getOccupation(),
                        g.getRelationship(),
                        g.isPrimaryContact()
                ))
                .toList();
    }

    private StudentResponse toResponse(
            Student s,
            List<GuardianResponse> guardians,
            EnrollmentResponse initialEnrollment) {
        return new StudentResponse(
                s.getId(),
                s.getAdmissionNumber(),
                s.getFirstName(),
                s.getLastName(),
                s.getMiddleName(),
                s.getDateOfBirth(),
                s.getGender(),
                s.getNationalId(),
                s.getAddress(),
                s.getMedicalNotes(),
                s.getStatus(),
                s.getAdmissionDate(),
                s.getCreatedAt(),
                guardians,
                initialEnrollment
        );
    }

    private String trimOrNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
