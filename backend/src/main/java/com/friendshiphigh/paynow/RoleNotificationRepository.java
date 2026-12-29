package com.friendshiphigh.paynow;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface RoleNotificationRepository extends JpaRepository<RoleNotification, Long> {
    List<RoleNotification> findTop20ByTargetRoleOrderByCreatedAtDesc(String targetRole);
    List<RoleNotification> findTop20ByTargetRoleInOrderByCreatedAtDesc(Collection<String> targetRoles);
}
