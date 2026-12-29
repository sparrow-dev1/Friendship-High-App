package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TeacherAllocationRepository extends JpaRepository<TeacherAllocation, Long> {

    @EntityGraph(attributePaths = {"teacher", "teacher.user", "schoolClass", "subject", "academicYear"})
    List<TeacherAllocation> findByAcademicYearId(Long academicYearId);

    @EntityGraph(attributePaths = {"teacher", "teacher.user", "schoolClass", "subject", "academicYear"})
    List<TeacherAllocation> findByTeacherIdAndAcademicYearId(Long teacherId, Long academicYearId);

    @EntityGraph(attributePaths = {"teacher", "teacher.user", "schoolClass", "subject", "academicYear"})
    List<TeacherAllocation> findBySchoolClassIdAndSubjectIdAndAcademicYearId(
            Long classId, Long subjectId, Long academicYearId);

    boolean existsByTeacherIdAndSchoolClassIdAndSubjectIdAndAcademicYearId(
            Long teacherId, Long classId, Long subjectId, Long academicYearId);
}
