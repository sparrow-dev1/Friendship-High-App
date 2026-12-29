package com.friendshiphigh.attendance;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "enrollment.schoolClass", "enrollment.term", "recordedBy"})
    List<AttendanceRecord> findByEnrollmentIdInAndAttendanceDate(Collection<Long> enrollmentIds, LocalDate attendanceDate);

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "enrollment.schoolClass", "enrollment.term", "recordedBy"})
    List<AttendanceRecord> findByEnrollmentTermIdAndEnrollmentSchoolClassIdAndAttendanceDateOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(
            Long termId, Long classId, LocalDate attendanceDate);

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "enrollment.schoolClass", "enrollment.term", "recordedBy"})
    List<AttendanceRecord> findByEnrollmentIdOrderByAttendanceDateDesc(Long enrollmentId);

    long countByEnrollmentId(Long enrollmentId);

    long countByEnrollmentIdAndStatus(Long enrollmentId, AttendanceStatus status);

    long countByEnrollmentIdAndStatusIn(Long enrollmentId, Collection<AttendanceStatus> statuses);

    /** Bulk distinct classIds that have attendance recorded on a given date (eliminates N+1). */
    @Query("""
            select distinct ar.enrollment.schoolClass.id
            from AttendanceRecord ar
            where ar.enrollment.term.id = :termId
              and ar.attendanceDate = :attendanceDate
            """)
    List<Long> findDistinctClassIdsMarkedOnDate(
            @Param("termId") Long termId,
            @Param("attendanceDate") LocalDate attendanceDate);

    @Query("""
            select ar.enrollment.id as enrollmentId,
                   ar.enrollment.student.id as studentId,
                   ar.enrollment.student.admissionNumber as admissionNumber,
                   ar.enrollment.student.firstName as firstName,
                   ar.enrollment.student.lastName as lastName,
                   ar.enrollment.schoolClass.id as classId,
                   ar.enrollment.schoolClass.displayName as className,
                   ar.enrollment.term.id as termId,
                   ar.enrollment.term.name as termName,
                   sum(case when ar.status = com.friendshiphigh.attendance.AttendanceStatus.ABSENT then 1 else 0 end) as unexcusedAbsences,
                   count(ar.id) as totalDaysRecorded,
                   max(case when ar.status = com.friendshiphigh.attendance.AttendanceStatus.ABSENT then ar.attendanceDate else null end) as lastAbsenceDate
            from AttendanceRecord ar
            where ar.enrollment.term.id = :termId
            group by ar.enrollment.id,
                     ar.enrollment.student.id,
                     ar.enrollment.student.admissionNumber,
                     ar.enrollment.student.firstName,
                     ar.enrollment.student.lastName,
                     ar.enrollment.schoolClass.id,
                     ar.enrollment.schoolClass.displayName,
                     ar.enrollment.term.id,
                     ar.enrollment.term.name
            having sum(case when ar.status = com.friendshiphigh.attendance.AttendanceStatus.ABSENT then 1 else 0 end) >= :minAbsences
            order by sum(case when ar.status = com.friendshiphigh.attendance.AttendanceStatus.ABSENT then 1 else 0 end) desc,
                     ar.enrollment.student.lastName asc,
                     ar.enrollment.student.firstName asc
            """)
    List<AtRiskAbsenteeProjection> findAtRiskAbsentees(
            @Param("termId") Long termId,
            @Param("minAbsences") long minAbsences);

    interface AtRiskAbsenteeProjection {
        Long getEnrollmentId();
        Long getStudentId();
        String getAdmissionNumber();
        String getFirstName();
        String getLastName();
        Long getClassId();
        String getClassName();
        Long getTermId();
        String getTermName();
        long getUnexcusedAbsences();
        long getTotalDaysRecorded();
        LocalDate getLastAbsenceDate();
    }
}
