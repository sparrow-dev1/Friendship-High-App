package com.friendshiphigh.academics;

import com.friendshiphigh.academics.dto.AcademicsDtos.AcademicYearResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateAcademicYearRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateClassRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateSubjectRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTeacherAllocationRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTeacherProfileRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.CreateTermRequest;
import com.friendshiphigh.academics.dto.AcademicsDtos.SchoolClassResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.SubjectResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TeacherAllocationResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TeacherProfileResponse;
import com.friendshiphigh.academics.dto.AcademicsDtos.TermResponse;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.seniormaster.TimetableSlot;
import com.friendshiphigh.seniormaster.TimetableSlotRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AcademicsService {

    private static final Set<String> UNRESTRICTED_ACADEMIC_ROLES = Set.of(
            "SUPER_ADMIN", "ADMIN", "HEAD", "DEPUTY_HEAD", "DEPUTY",
            "SENIOR_MASTER", "SENIOR_TEACHER", "SENIOR_WOMAN",
            "HOD", "BURSAR", "ACCOUNTANT", "ACCOUNTS_CLERK", "RECEPTIONIST"
    );

    private final AcademicYearRepository academicYearRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final SubjectRepository subjectRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<AcademicYearResponse> getAcademicYears() {
        return academicYearRepository.findAllByOrderByStartDateDesc().stream()
                .map(this::toYearResponse)
                .toList();
    }

    @Transactional
    public AcademicYearResponse createAcademicYear(CreateAcademicYearRequest request) {
        if (academicYearRepository.existsByYearName(request.yearName().trim())) {
            throw new ConflictException("Academic year already exists: " + request.yearName());
        }
        if (request.endDate().isBefore(request.startDate())) {
            throw new BadRequestException("End date must be after start date");
        }
        if (request.current()) {
            academicYearRepository.findByCurrentTrue().ifPresent(existing -> {
                existing.setCurrent(false);
                academicYearRepository.save(existing);
            });
        }
        AcademicYear saved = academicYearRepository.save(AcademicYear.builder()
                .yearName(request.yearName().trim())
                .startDate(request.startDate())
                .endDate(request.endDate())
                .current(request.current())
                .build());
        return toYearResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TermResponse> getTerms(Long academicYearId) {
        List<Term> terms = (academicYearId != null)
                ? termRepository.findByAcademicYearIdOrderByStartDateAsc(academicYearId)
                : termRepository.findAllByOrderByStartDateDesc();
        return terms.stream().map(this::toTermResponse).toList();
    }

    @Transactional
    public TermResponse createTerm(CreateTermRequest request) {
        AcademicYear year = academicYearRepository.findById(request.academicYearId())
                .orElseThrow(() -> new ResourceNotFoundException("Academic year not found: " + request.academicYearId()));
        if (termRepository.existsByAcademicYearIdAndNameIgnoreCase(year.getId(), request.name().trim())) {
            throw new ConflictException("Term already exists for this academic year: " + request.name());
        }
        if (request.endDate().isBefore(request.startDate())) {
            throw new BadRequestException("End date must be after start date");
        }
        if (request.current()) {
            termRepository.findByCurrentTrue().ifPresent(existing -> {
                existing.setCurrent(false);
                termRepository.save(existing);
            });
        }
        Term saved = termRepository.save(Term.builder()
                .academicYear(year)
                .name(request.name().trim())
                .startDate(request.startDate())
                .endDate(request.endDate())
                .current(request.current())
                .build());
        return toTermResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<SchoolClassResponse> getClasses(boolean activeOnly) {
        List<SchoolClass> classes = activeOnly
                ? schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc()
                : schoolClassRepository.findAllByOrderByFormLevelAscStreamNameAsc();
        Set<Long> allowedClassIds = resolveScopedTeacherClassIds();
        if (allowedClassIds != null) {
            classes = classes.stream()
                    .filter(c -> allowedClassIds.contains(c.getId()))
                    .toList();
        }
        return classes.stream().map(this::toClassResponse).toList();
    }

    @Transactional
    public SchoolClassResponse createClass(CreateClassRequest request) {
        if (schoolClassRepository.existsByDisplayNameIgnoreCase(request.displayName().trim())) {
            throw new ConflictException("Class already exists: " + request.displayName());
        }
        SchoolClass saved = schoolClassRepository.save(SchoolClass.builder()
                .formLevel(request.formLevel())
                .streamName(request.streamName().trim())
                .displayName(request.displayName().trim())
                .capacity(request.capacity() != null ? request.capacity() : 40)
                .active(true)
                .build());
        return toClassResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<SubjectResponse> getSubjects(boolean activeOnly) {
        List<Subject> subjects = activeOnly
                ? subjectRepository.findByActiveTrueOrderByNameAsc()
                : subjectRepository.findAllByOrderByNameAsc();
        Set<Long> allowedSubjectIds = resolveScopedTeacherSubjectIds();
        if (allowedSubjectIds != null) {
            subjects = subjects.stream()
                    .filter(s -> allowedSubjectIds.contains(s.getId()))
                    .toList();
        }
        return subjects.stream().map(this::toSubjectResponse).toList();
    }

    @Transactional
    public SubjectResponse createSubject(CreateSubjectRequest request) {
        String code = request.code().trim().toUpperCase();
        String name = request.name().trim();
        if (subjectRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Subject code already exists: " + code);
        }
        if (subjectRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Subject name already exists: " + name);
        }
        Subject saved = subjectRepository.save(Subject.builder()
                .code(code)
                .name(name)
                .department(request.department())
                .active(true)
                .build());
        return toSubjectResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TeacherProfileResponse> getTeachers() {
        return teacherProfileRepository.findByActiveTrueOrderByIdAsc().stream()
                .map(this::toTeacherResponse)
                .toList();
    }

    @Transactional
    public TeacherProfileResponse createTeacherProfile(CreateTeacherProfileRequest request) {
        User user = userRepository.findById(request.userId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + request.userId()));
        if (teacherProfileRepository.existsByUserId(user.getId())) {
            throw new ConflictException("Teacher profile already exists for user: " + user.getUsername());
        }
        if (request.employeeNumber() != null && !request.employeeNumber().isBlank()
                && teacherProfileRepository.existsByEmployeeNumber(request.employeeNumber().trim())) {
            throw new ConflictException("Employee number already exists: " + request.employeeNumber());
        }
        TeacherProfile saved = teacherProfileRepository.save(TeacherProfile.builder()
                .user(user)
                .employeeNumber(request.employeeNumber())
                .phone(request.phone())
                .department(request.department())
                .specialization(request.specialization())
                .active(true)
                .build());
        return toTeacherResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TeacherAllocationResponse> getTeacherAllocations(Long academicYearId, Long teacherId) {
        Long resolvedYearId = academicYearId != null
                ? academicYearId
                : academicYearRepository.findByCurrentTrue()
                .orElseThrow(() -> new ResourceNotFoundException("No current academic year configured"))
                .getId();

        List<TeacherAllocation> allocations = (teacherId != null)
                ? teacherAllocationRepository.findByTeacherIdAndAcademicYearId(teacherId, resolvedYearId)
                : teacherAllocationRepository.findByAcademicYearId(resolvedYearId);

        return allocations.stream().map(this::toAllocationResponse).toList();
    }

    @Transactional
    public TeacherAllocationResponse allocateTeacher(CreateTeacherAllocationRequest request) {
        if (teacherAllocationRepository.existsByTeacherIdAndSchoolClassIdAndSubjectIdAndAcademicYearId(
                request.teacherId(), request.classId(), request.subjectId(), request.academicYearId())) {
            throw new ConflictException("Teacher is already allocated to this class and subject for this academic year");
        }
        TeacherProfile teacher = teacherProfileRepository.findById(request.teacherId())
                .orElseThrow(() -> new ResourceNotFoundException("Teacher profile not found: " + request.teacherId()));
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Subject subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found: " + request.subjectId()));
        AcademicYear academicYear = academicYearRepository.findById(request.academicYearId())
                .orElseThrow(() -> new ResourceNotFoundException("Academic year not found: " + request.academicYearId()));

        TeacherAllocation saved = teacherAllocationRepository.save(TeacherAllocation.builder()
                .teacher(teacher)
                .schoolClass(schoolClass)
                .subject(subject)
                .academicYear(academicYear)
                .build());
        return toAllocationResponse(saved);
    }

    private AcademicYearResponse toYearResponse(AcademicYear ay) {
        return new AcademicYearResponse(ay.getId(), ay.getYearName(), ay.getStartDate(), ay.getEndDate(), ay.isCurrent());
    }

    private TermResponse toTermResponse(Term t) {
        return new TermResponse(
                t.getId(),
                t.getAcademicYear().getId(),
                t.getAcademicYear().getYearName(),
                t.getName(),
                t.getStartDate(),
                t.getEndDate(),
                t.isCurrent()
        );
    }

    private SchoolClassResponse toClassResponse(SchoolClass c) {
        return new SchoolClassResponse(
                c.getId(),
                c.getFormLevel(),
                c.getStreamName(),
                c.getDisplayName(),
                c.getCapacity(),
                c.isActive()
        );
    }

    private SubjectResponse toSubjectResponse(Subject s) {
        return new SubjectResponse(s.getId(), s.getCode(), s.getName(), s.getDepartment(), s.isActive());
    }

    private TeacherProfileResponse toTeacherResponse(TeacherProfile tp) {
        return new TeacherProfileResponse(
                tp.getId(),
                tp.getUser().getId(),
                tp.getUser().getUsername(),
                tp.getUser().getFullName(),
                tp.getUser().getEmail(),
                tp.getEmployeeNumber(),
                tp.getPhone(),
                tp.getDepartment(),
                tp.getSpecialization(),
                tp.isActive()
        );
    }

    private TeacherAllocationResponse toAllocationResponse(TeacherAllocation ta) {
        return new TeacherAllocationResponse(
                ta.getId(),
                ta.getTeacher().getId(),
                ta.getTeacher().getUser().getFullName(),
                ta.getSchoolClass().getId(),
                ta.getSchoolClass().getDisplayName(),
                ta.getSubject().getId(),
                ta.getSubject().getCode(),
                ta.getSubject().getName(),
                ta.getAcademicYear().getId(),
                ta.getAcademicYear().getYearName()
        );
    }

    private CustomUserDetails currentTeacherOnlyOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails details)) {
            return null;
        }
        boolean unrestricted = details.getRoles().stream().anyMatch(UNRESTRICTED_ACADEMIC_ROLES::contains);
        if (unrestricted) {
            return null;
        }
        return details.getRoles().contains("TEACHER") ? details : null;
    }

    private Set<Long> resolveScopedTeacherClassIds() {
        CustomUserDetails teacher = currentTeacherOnlyOrNull();
        if (teacher == null) {
            return null;
        }
        Set<Long> ids = new HashSet<>();
        termRepository.findByCurrentTrue().ifPresent(term -> {
            for (TimetableSlot slot : timetableSlotRepository
                    .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(term.getId(), teacher.getId())) {
                ids.add(slot.getSchoolClass().getId());
            }
            teacherProfileRepository.findByUserId(teacher.getId()).ifPresent(tp -> {
                for (TeacherAllocation alloc : teacherAllocationRepository
                        .findByTeacherIdAndAcademicYearId(tp.getId(), term.getAcademicYear().getId())) {
                    ids.add(alloc.getSchoolClass().getId());
                }
            });
        });
        return ids;
    }

    private Set<Long> resolveScopedTeacherSubjectIds() {
        CustomUserDetails teacher = currentTeacherOnlyOrNull();
        if (teacher == null) {
            return null;
        }
        Set<Long> ids = new HashSet<>();
        termRepository.findByCurrentTrue().ifPresent(term -> {
            for (TimetableSlot slot : timetableSlotRepository
                    .findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(term.getId(), teacher.getId())) {
                ids.add(slot.getSubject().getId());
                if (slot.getSecondarySubject() != null) {
                    ids.add(slot.getSecondarySubject().getId());
                }
            }
            teacherProfileRepository.findByUserId(teacher.getId()).ifPresent(tp -> {
                for (TeacherAllocation alloc : teacherAllocationRepository
                        .findByTeacherIdAndAcademicYearId(tp.getId(), term.getAcademicYear().getId())) {
                    ids.add(alloc.getSubject().getId());
                }
            });
        });
        return ids;
    }
}
