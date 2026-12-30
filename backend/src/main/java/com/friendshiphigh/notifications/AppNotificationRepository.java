package com.friendshiphigh.notifications;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AppNotificationRepository extends JpaRepository<AppNotification, Long> {

    @EntityGraph(attributePaths = {"sender"})
    List<AppNotification> findByRecipientIdAndReadFalseOrderByCreatedAtDesc(Long recipientId);

    long countByRecipientIdAndReadFalse(Long recipientId);

    Optional<AppNotification> findByIdAndRecipientId(Long id, Long recipientId);
}
