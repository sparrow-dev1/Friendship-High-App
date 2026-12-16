package com.friendshiphigh.marks;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface AssessmentRepository extends JpaRepository<Assessment, Long> {

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    Optional<Assessment> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findByTermIdAndSchoolClassIdAndSubjectIdOrderByCreatedAtAsc(
            Long termId, Long classId, Long subjectId);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findByTermIdAndSchoolClassIdOrderBySubjectNameAscCreatedAtAsc(
            Long termId, Long classId);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findByTermIdAndSchoolClassIdAndStatusOrderBySubjectNameAscCreatedAtAsc(
            Long termId, Long classId, AssessmentStatus status);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findByTermIdAndStatusOrderByCreatedAtDesc(Long termId, AssessmentStatus status);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findByTermIdOrderByCreatedAtDesc(Long termId);

    @EntityGraph(attributePaths = {"academicYear", "term", "schoolClass", "subject", "createdBy", "approvedBy"})
    List<Assessment> findAllByOrderByCreatedAtDesc();

    @Query("""
            select coalesce(sum(a.weightPercentage), 0)
            from Assessment a
            where a.term.id = :termId
              and a.schoolClass.id = :classId
              and a.subject.id = :subjectId
            """)
    BigDecimal sumWeightPercentageByTermIdAndSchoolClassIdAndSubjectId(
            @Param("termId") Long termId,
            @Param("classId") Long classId,
            @Param("subjectId") Long subjectId);
}
