package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {

    boolean existsByStudentIdAndTermId(Long studentId, Long termId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    Optional<Enrollment> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    Optional<Enrollment> findByStudentIdAndTermId(Long studentId, Long termId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(Long termId, Long classId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(Long termId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findBySchoolIdAndTermId(Long schoolId, Long termId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findByStudentIdOrderByEnrolledDateDesc(Long studentId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findByTermIdAndStudentIdIn(Long termId, List<Long> studentIds);

    long countByTermIdAndSchoolClassId(Long termId, Long classId);

    @Query("select count(distinct e.student.id) from Enrollment e where e.schoolClass.id = :classId")
    long countDistinctStudentsBySchoolClassId(@Param("classId") Long classId);

    /** Bulk [classId, count] for an entire term (eliminates N+1). */
    @Query("""
            select e.schoolClass.id, count(e.id)
            from Enrollment e
            where e.term.id = :termId
            group by e.schoolClass.id
            """)
    List<Object[]> countBySchoolClassForTerm(@Param("termId") Long termId);

    /** True when the enrollment belongs to the student linked to the given portal user. */
    boolean existsByIdAndStudentUserId(Long id, Long userId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    List<Enrollment> findByStudentUserIdOrderByEnrolledDateDesc(Long userId);

    @EntityGraph(attributePaths = {"student", "academicYear", "term", "schoolClass"})
    @Query("""
            select e
            from Enrollment e, StudentGuardian sg
            where sg.student = e.student
              and sg.parent.user.id = :userId
            order by e.enrolledDate desc
            """)
    List<Enrollment> findByGuardianUserId(@Param("userId") Long userId);

    /** True when the given portal user is a registered guardian of the enrolled student. */
    @Query("""
            select case when count(sg) > 0 then true else false end
            from Enrollment e, StudentGuardian sg
            where e.id = :enrollmentId
              and sg.student = e.student
              and sg.parent.user.id = :userId
            """)
    boolean isGuardianOfEnrollment(@Param("enrollmentId") Long enrollmentId, @Param("userId") Long userId);
}
