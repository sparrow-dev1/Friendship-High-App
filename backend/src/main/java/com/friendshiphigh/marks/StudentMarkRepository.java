package com.friendshiphigh.marks;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface StudentMarkRepository extends JpaRepository<StudentMark, Long> {

    @EntityGraph(attributePaths = {"assessment", "enrollment", "enrollment.student", "enteredBy"})
    List<StudentMark> findByAssessmentIdOrderByEnrollmentStudentLastNameAscEnrollmentStudentFirstNameAsc(Long assessmentId);

    @EntityGraph(attributePaths = {"assessment", "enrollment", "enrollment.student", "enteredBy"})
    List<StudentMark> findByAssessmentIdAndEnrollmentIdIn(Long assessmentId, Collection<Long> enrollmentIds);

    @EntityGraph(attributePaths = {"assessment", "assessment.subject", "enrollment", "enrollment.student"})
    List<StudentMark> findByAssessmentIdIn(Collection<Long> assessmentIds);

    @EntityGraph(attributePaths = {"assessment", "assessment.subject", "assessment.term", "enrollment"})
    List<StudentMark> findByEnrollmentIdOrderByUpdatedAtDesc(Long enrollmentId);

    long countByAssessmentId(Long assessmentId);
}
