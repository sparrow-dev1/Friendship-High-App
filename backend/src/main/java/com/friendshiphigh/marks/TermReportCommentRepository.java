package com.friendshiphigh.marks;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface TermReportCommentRepository extends JpaRepository<TermReportComment, Long> {

    Optional<TermReportComment> findByEnrollmentId(Long enrollmentId);
}
