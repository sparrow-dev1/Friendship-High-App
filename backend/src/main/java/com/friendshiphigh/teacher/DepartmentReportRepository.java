package com.friendshiphigh.teacher;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DepartmentReportRepository extends JpaRepository<DepartmentReport, Long> {

    @EntityGraph(attributePaths = {"department", "term", "submittedBy"})
    List<DepartmentReport> findByDepartmentIdOrderByCreatedAtDesc(Long departmentId);
}
