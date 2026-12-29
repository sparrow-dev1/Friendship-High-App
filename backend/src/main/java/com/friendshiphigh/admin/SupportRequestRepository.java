package com.friendshiphigh.admin;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SupportRequestRepository extends JpaRepository<SupportRequest, Long> {

    @EntityGraph(attributePaths = {"user", "resolvedBy", "school"})
    List<SupportRequest> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"user", "resolvedBy", "school"})
    List<SupportRequest> findByStatusOrderByCreatedAtDesc(String status);

    @EntityGraph(attributePaths = {"user", "resolvedBy", "school"})
    List<SupportRequest> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);

    @EntityGraph(attributePaths = {"user", "resolvedBy", "school"})
    List<SupportRequest> findByUserIdOrderByCreatedAtDesc(Long userId);

    long countByStatusAndRequestType(String status, String requestType);

    long countByStatus(String status);
}
