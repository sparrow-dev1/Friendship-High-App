package com.friendshiphigh.finance;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    boolean existsByBankReference(String bankReference);

    /** Row lock prevents a payment being verified or reversed twice concurrently. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"invoice", "capturedBy", "verifiedBy", "reversedPayment"})
    List<Payment> findByEnrollmentIdOrderByCreatedAtAscIdAsc(Long enrollmentId);

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "invoice", "capturedBy", "verifiedBy", "reversedPayment"})
    List<Payment> findByStatusOrderByCreatedAtAscIdAsc(PaymentStatus status);

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "invoice", "capturedBy", "verifiedBy", "reversedPayment"})
    List<Payment> findByEnrollmentIdAndStatusOrderByCreatedAtAscIdAsc(Long enrollmentId, PaymentStatus status);

    @EntityGraph(attributePaths = {"enrollment", "enrollment.student", "invoice", "capturedBy", "verifiedBy", "reversedPayment"})
    Optional<Payment> findWithDetailsById(Long id);

    List<Payment> findByEnrollmentIdAndCurrencyAndInvoiceIsNull(Long enrollmentId, Currency currency);

    /** Net confirmed ledger total for an invoice (reversals carry negative amounts). */
    @Query("""
            select coalesce(sum(p.amount), 0)
            from Payment p
            where p.invoice.id = :invoiceId and p.status in :statuses
            """)
    BigDecimal sumAmountByInvoiceAndStatuses(@Param("invoiceId") Long invoiceId,
                                             @Param("statuses") Collection<PaymentStatus> statuses);

    /** [currency, status, sum(amount)] for one enrollment. */
    @Query("""
            select p.currency, p.status, coalesce(sum(p.amount), 0)
            from Payment p
            where p.enrollment.id = :enrollmentId
            group by p.currency, p.status
            """)
    List<Object[]> sumByCurrencyAndStatus(@Param("enrollmentId") Long enrollmentId);

    /** Bulk [enrollmentId, currency, status, sum(amount)] for an entire term (eliminates N+1). */
    @Query("""
            select p.enrollment.id, p.currency, p.status, coalesce(sum(p.amount), 0)
            from Payment p
            where p.enrollment.term.id = :termId
            group by p.enrollment.id, p.currency, p.status
            """)
    List<Object[]> sumByEnrollmentCurrencyAndStatusForTerm(@Param("termId") Long termId);

    /** [currency, paymentMethod, count, sum(amount)] for ledger entries confirmed in the window. */
    @Query("""
            select p.currency, p.paymentMethod, count(p), coalesce(sum(p.amount), 0)
            from Payment p
            where p.verifiedAt >= :from and p.verifiedAt < :to and p.status in :statuses
            group by p.currency, p.paymentMethod
            """)
    List<Object[]> summarizeConfirmedBetween(@Param("from") OffsetDateTime from,
                                             @Param("to") OffsetDateTime to,
                                             @Param("statuses") Collection<PaymentStatus> statuses);

    /** [currency, count, sum(amount)] for deposits captured in the window and still awaiting verification. */
    @Query("""
            select p.currency, count(p), coalesce(sum(p.amount), 0)
            from Payment p
            where p.createdAt >= :from and p.createdAt < :to and p.status = :status
            group by p.currency
            """)
    List<Object[]> summarizeCapturedBetween(@Param("from") OffsetDateTime from,
                                            @Param("to") OffsetDateTime to,
                                            @Param("status") PaymentStatus status);
}
