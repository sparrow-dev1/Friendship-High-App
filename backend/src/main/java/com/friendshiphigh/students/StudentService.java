package com.friendshiphigh.students;

import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.EnrollmentService;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateEnrollmentRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.EnrollmentResponse;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.parents.Parent;
import com.friendshiphigh.parents.ParentRepository;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.students.dto.StudentDtos.GuardianRequest;
import com.friendshiphigh.students.dto.StudentDtos.GuardianResponse;
import com.friendshiphigh.students.dto.StudentDtos.NextStudentIdResponse;
import com.friendshiphigh.students.dto.StudentDtos.RegisterStudentRequest;
import com.friendshiphigh.students.dto.StudentDtos.StudentResponse;
import com.friendshiphigh.students.dto.StudentDtos.UpdateStudentRequest;
import com.friendshiphigh.tenancy.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class StudentService {

    private final StudentRepository studentRepository;
    private final ParentRepository parentRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SchoolRepository schoolRepository;
    private final TermRepository termRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final EnrollmentService enrollmentService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public NextStudentIdResponse previewNextStudentId(Long classId) {
        SchoolClass cls = schoolClassRepository.findById(classId)
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + classId));

        Long resolvedSchoolId = cls.getSchoolId() != null
                ? cls.getSchoolId()
                : TenantContext.resolveCurrentSchoolIdOrNull();
        School school = resolvedSchoolId != null
                ? schoolRepository.findById(resolvedSchoolId).orElse(null)
                : null;

        String schoolInitials = (school != null && school.getInitials() != null && !school.getInitials().isBlank())
                ? school.getInitials().trim().toUpperCase(Locale.ROOT)
                : (school != null ? School.deriveInitialsFromName(school.getName()) : "FHS");

        int formLevel = cls.getFormLevel() != null && cls.getFormLevel() > 0 ? cls.getFormLevel() : 1;
        String classInitial = extractClassInitial(cls);
        int yearTwoDigits = LocalDate.now().getYear() % 100;

        Optional<Term> activeTerm = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        long classCount = activeTerm
                .map(t -> enrollmentRepository.countByTermIdAndSchoolClassId(t.getId(), cls.getId()))
                .orElse(0L);
        long distinctHistorical = enrollmentRepository.countDistinctStudentsBySchoolClassId(cls.getId());
        int seq = (int) Math.max(classCount, distinctHistorical) + 1;

        String candidate = formatClassStudentId(schoolInitials, yearTwoDigits, formLevel, seq, classInitial);
        while (admissionNumberExistsGlobally(candidate)) {
            seq++;
            candidate = formatClassStudentId(schoolInitials, yearTwoDigits, formLevel, seq, classInitial);
        }

        return new NextStudentIdResponse(
                cls.getId(),
                cls.getDisplayName(),
                formLevel,
                classInitial,
                schoolInitials,
                seq,
                candidate
        );
    }

    public static String extractClassInitial(SchoolClass cls) {
        String raw = cls.getStreamName() != null ? cls.getStreamName().trim() : "";
        String stripped = raw.replaceFirst("^[0-9\\s\\-]+", "");
        for (int i = 0; i < stripped.length(); i++) {
            char ch = stripped.charAt(i);
            if (Character.isLetterOrDigit(ch)) {
                return String.valueOf(Character.toUpperCase(ch));
            }
        }
        String display = cls.getDisplayName() != null ? cls.getDisplayName().trim() : "";
        String displayStripped = display.replaceFirst("^(?i)(form|grade)\\s*[0-9]+\\s*", "")
                .replaceFirst("^[0-9\\s\\-]+", "");
        for (int i = 0; i < displayStripped.length(); i++) {
            char ch = displayStripped.charAt(i);
            if (Character.isLetter(ch)) {
                return String.valueOf(Character.toUpperCase(ch));
            }
        }
        return "A";
    }

    public static String formatClassStudentId(
            String schoolInitials,
            int yearTwoDigits,
            int formLevel,
            int seq,
            String classInitial) {
        String seqPart = seq < 100 ? String.format("%02d", seq) : String.valueOf(seq);
        return String.format("%s%02d%02d%s%s", schoolInitials, yearTwoDigits, formLevel, seqPart, classInitial);
    }

    private boolean admissionNumberExistsGlobally(String candidate) {
        return Boolean.TRUE.equals(
                TenantContext.runBypassingTenantFilter(
                        () -> studentRepository.findByAdmissionNumber(candidate).isPresent()
                )
        );
    }

    @Transactional
    public StudentResponse registerStudent(RegisterStudentRequest request) {
        LocalDate admissionDate = request.admissionDate() != null ? request.admissionDate() : LocalDate.now();
        String admissionNumber = request.initialClassId() != null
                ? previewNextStudentId(request.initialClassId()).studentId()
                : generateNextAdmissionNumber(admissionDate.getYear());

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
