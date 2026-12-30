package com.friendshiphigh.head;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StaffReminderRepository extends JpaRepository<StaffReminder, Long> {

    @EntityGraph(attributePaths = {"sender"})
    List<StaffReminder> findByRecipientIdOrderByCreatedAtDesc(Long recipientUserId);

    @EntityGraph(attributePaths = {"recipient", "sender"})
    List<StaffReminder> findAllByOrderByCreatedAtDesc();
}
