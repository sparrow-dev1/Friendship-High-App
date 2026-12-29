package com.friendshiphigh.paynow;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaynowTransactionRepository extends JpaRepository<PaynowTransaction, Long> {

    @EntityGraph(attributePaths = {"student", "enrollment", "initiatedBy", "payment"})
    Optional<PaynowTransaction> findByReference(String reference);

    /** Pessimistic row lock prevents duplicate credit / POP generation on concurrent Paynow webhooks. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from PaynowTransaction t where t.reference = :reference")
    Optional<PaynowTransaction> findByReferenceForUpdate(@Param("reference") String reference);

    @EntityGraph(attributePaths = {"student", "enrollment"})
    List<PaynowTransaction> findByStudentIdOrderByCreatedAtDesc(Long studentId);

    @EntityGraph(attributePaths = {"student", "enrollment"})
    List<PaynowTransaction> findByInitiatedByIdOrderByCreatedAtDesc(Long initiatedById);
}
