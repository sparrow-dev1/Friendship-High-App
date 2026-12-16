package com.friendshiphigh.attendance;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.attendance.dto.AttendanceDtos.AtRiskAbsenteeResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.AttendanceEntryRequest;
import com.friendshiphigh.attendance.dto.AttendanceDtos.AttendanceRecordResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.BulkAttendanceRequest;
import com.friendshiphigh.attendance.dto.AttendanceDtos.BulkAttendanceResponse;
import com.friendshiphigh.attendance.dto.AttendanceDtos.StudentAttendanceSummaryResponse;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AttendanceService {

    private final AttendanceRecordRepository attendanceRecordRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final TermRepository termRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional
    public BulkAttendanceResponse recordBulkAttendance(BulkAttendanceRequest request) {
        SchoolClass schoolClass = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
        Term term = termRepository.findById(request.termId())
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + request.termId()));

        Set<Long> seenEnrollmentIds = new HashSet<>();
        for (AttendanceEntryRequest entry : request.records()) {
            if (!seenEnrollmentIds.add(entry.enrollmentId())) {
                throw new BadRequestException("Duplicate enrollmentId in bulk attendance request: " + entry.enrollmentId());
            }
        }

        // Load all enrollments in this class & term so we verify Time-Capsule membership in one query
        Map<Long, Enrollment> classEnrollments = enrollmentRepository
                .findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(term.getId(), schoolClass.getId())
                .stream()
                .collect(Collectors.toMap(Enrollment::getId, Function.identity()));

        for (Long enrollmentId : seenEnrollmentIds) {
            if (!classEnrollments.containsKey(enrollmentId)) {
                throw new BadRequestException(
                        "Enrollment " + enrollmentId + " does not belong to class " + schoolClass.getDisplayName()
                                + " in " + term.getName());
            }
        }

        Map<Long, AttendanceRecord> existingByEnrollment = attendanceRecordRepository
                .findByEnrollmentIdInAndAttendanceDate(seenEnrollmentIds, request.attendanceDate())
                .stream()
                .collect(Collectors.toMap(ar -> ar.getEnrollment().getId(), Function.identity()));

        User recorder = resolveCurrentUser();
        List<AttendanceRecord> toSave = new ArrayList<>(request.records().size());
        int createdCount = 0;
        int updatedCount = 0;

        for (AttendanceEntryRequest entry : request.records()) {
            AttendanceRecord existing = existingByEnrollment.get(entry.enrollmentId());
            String trimmedRemarks = trimToNull(entry.remarks());

            if (existing != null) {
                existing.setStatus(entry.status());
                existing.setRemarks(trimmedRemarks);
                existing.setRecordedBy(recorder);
                toSave.add(existing);
                updatedCount++;
            } else {
                AttendanceRecord created = AttendanceRecord.builder()
                        .enrollment(classEnrollments.get(entry.enrollmentId()))
                        .attendanceDate(request.attendanceDate())
                        .status(entry.status())
                        .remarks(trimmedRemarks)
                        .recordedBy(recorder)
                        .build();
                toSave.add(created);
                createdCount++;
            }
        }

        List<AttendanceRecord> saved = attendanceRecordRepository.saveAll(toSave);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("classId", schoolClass.getId());
        details.put("className", schoolClass.getDisplayName());
        details.put("termId", term.getId());
        details.put("attendanceDate", request.attendanceDate().toString());
        details.put("createdCount", createdCount);
        details.put("updatedCount", updatedCount);
        auditService.log(
                "ATTENDANCE_BULK_RECORDED",
                "attendance_records",
                schoolClass.getId() + ":" + request.attendanceDate(),
                details
        );

        List<AttendanceRecordResponse> responses = saved.stream()
                .sorted(Comparator
                        .comparing((AttendanceRecord ar) -> ar.getEnrollment().getStudent().getLastName(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(ar -> ar.getEnrollment().getStudent().getFirstName(), String.CASE_INSENSITIVE_ORDER))
                .map(this::toResponse)
                .toList();

        return new BulkAttendanceResponse(
                schoolClass.getId(),
                schoolClass.getDisplayName(),
                term.getId(),
                term.getName(),
                request.attendanceDate(),
                createdCount,
                updatedCount,
                responses
        );
    }

    @Transactional(readOnly = true)
    public List<AttendanceRecordResponse> getClassRegister(Long classId, Long termId, LocalDate date) {
        if (!schoolClassRepository.existsById(classId)) {
            throw new ResourceNotFoundException("Class not found: " + classId);
        }
        if (!termRepository.existsById(termId)) {
            throw new ResourceNotFoundException("Term not found: " + termId);
        }
        return attendanceRecordRepository
                .findByEnrollmentTermIdAndEnrollmentSchoolClassIdAndAttendanceDateOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(
                        termId, classId, date)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AtRiskAbsenteeResponse> getAtRiskAbsentees(Long termId, int minAbsences) {
        if (!termRepository.existsById(termId)) {
            throw new ResourceNotFoundException("Term not found: " + termId);
        }
        int threshold = minAbsences < 1 ? 3 : minAbsences;
        return attendanceRecordRepository.findAtRiskAbsentees(termId, threshold)
                .stream()
                .map(p -> new AtRiskAbsenteeResponse(
                        p.getEnrollmentId(),
                        p.getStudentId(),
                        p.getAdmissionNumber(),
                        p.getFirstName() + " " + p.getLastName(),
                        p.getClassId(),
                        p.getClassName(),
                        p.getTermId(),
                        p.getTermName(),
                        p.getUnexcusedAbsences(),
                        p.getTotalDaysRecorded(),
                        p.getLastAbsenceDate()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public StudentAttendanceSummaryResponse getStudentAttendance(Long enrollmentId) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));
        List<AttendanceRecord> records = attendanceRecordRepository.findByEnrollmentIdOrderByAttendanceDateDesc(enrollmentId);

        long present = records.stream().filter(r -> r.getStatus() == AttendanceStatus.PRESENT).count();
        long late = records.stream().filter(r -> r.getStatus() == AttendanceStatus.LATE).count();
        long absent = records.stream().filter(r -> r.getStatus() == AttendanceStatus.ABSENT).count();
        long excused = records.stream().filter(r -> r.getStatus() == AttendanceStatus.EXCUSED).count();

        Student student = enrollment.getStudent();
        return new StudentAttendanceSummaryResponse(
                enrollment.getId(),
                student.getId(),
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                enrollment.getSchoolClass().getId(),
                enrollment.getSchoolClass().getDisplayName(),
                enrollment.getTerm().getId(),
                enrollment.getTerm().getName(),
                records.size(),
                present,
                late,
                absent,
                excused,
                records.stream().map(this::toResponse).toList()
        );
    }

    private AttendanceRecordResponse toResponse(AttendanceRecord record) {
        Enrollment enrollment = record.getEnrollment();
        Student student = enrollment.getStudent();
        User recorder = record.getRecordedBy();
        return new AttendanceRecordResponse(
                record.getId(),
                enrollment.getId(),
                student.getId(),
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                enrollment.getSchoolClass().getId(),
                enrollment.getSchoolClass().getDisplayName(),
                enrollment.getTerm().getId(),
                record.getAttendanceDate(),
                record.getStatus(),
                record.getRemarks(),
                recorder.getId(),
                recorder.getFullName(),
                record.getCreatedAt(),
                record.getUpdatedAt()
        );
    }

    private User resolveCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails userDetails)) {
            throw new AccessDeniedException("Authenticated user is required");
        }
        return userRepository.findById(userDetails.getId())
                .orElseThrow(() -> new AccessDeniedException("Authenticated user not found"));
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
