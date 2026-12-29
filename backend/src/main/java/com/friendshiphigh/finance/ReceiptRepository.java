package com.friendshiphigh.finance;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReceiptRepository extends JpaRepository<Receipt, Long> {

    /** Collision-free under concurrency: sequences are never rolled back or handed out twice. */
    @Query(value = "SELECT nextval('receipt_number_seq')", nativeQuery = true)
    Long nextReceiptSequence();

    boolean existsByPaymentId(Long paymentId);

    Optional<Receipt> findByPaymentId(Long paymentId);

    @EntityGraph(attributePaths = {"payment", "issuedBy"})
    List<Receipt> findByPaymentEnrollmentIdOrderByIssuedAtAscIdAsc(Long enrollmentId);

    @EntityGraph(attributePaths = {"payment", "payment.enrollment", "issuedBy"})
    List<Receipt> findByPaymentEnrollmentTermIdOrderByIssuedAtAscIdAsc(Long termId);

    List<Receipt> findByPaymentIdIn(Collection<Long> paymentIds);
}
