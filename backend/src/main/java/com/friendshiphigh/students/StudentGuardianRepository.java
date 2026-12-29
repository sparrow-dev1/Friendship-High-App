package com.friendshiphigh.students;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface StudentGuardianRepository extends JpaRepository<StudentGuardian, StudentGuardianId> {

    @EntityGraph(attributePaths = {"parent"})
    List<StudentGuardian> findByStudentId(Long studentId);

    @EntityGraph(attributePaths = {"parent", "student"})
    List<StudentGuardian> findByStudentIdIn(Collection<Long> studentIds);

    @EntityGraph(attributePaths = {"student"})
    List<StudentGuardian> findByParentId(Long parentId);
}
