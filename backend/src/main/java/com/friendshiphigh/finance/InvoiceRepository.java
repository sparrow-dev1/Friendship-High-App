package com.friendshiphigh.finance;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    /** Collision-free under concurrency: sequences are never rolled back or handed out twice. */
    @Query(value = "SELECT nextval('invoice_number_seq')", nativeQuery = true)
    Long nextInvoiceSequence();

    boolean existsByEnrollmentIdAndCurrency(Long enrollmentId, Currency currency);

    Optional<Invoice> findByEnrollmentIdAndCurrency(Long enrollmentId, Currency currency);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Invoice i where i.id = :id")
    Optional<Invoice> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"items"})
    List<Invoice> findByEnrollmentIdOrderByCurrencyAsc(Long enrollmentId);

    /** [enrollmentId, currency] pairs already invoiced for a term. */
    @Query("select i.enrollment.id, i.currency from Invoice i where i.enrollment.term.id = :termId")
    List<Object[]> findInvoicedEnrollmentCurrencyPairsByTermId(@Param("termId") Long termId);

    /** [currency, sum(totalAmount)] for one enrollment. */
    @Query("""
            select i.currency, coalesce(sum(i.totalAmount), 0)
            from Invoice i
            where i.enrollment.id = :enrollmentId
            group by i.currency
            """)
    List<Object[]> sumInvoicedByCurrency(@Param("enrollmentId") Long enrollmentId);

    /** Bulk [enrollmentId, currency, sum(totalAmount)] for an entire term (eliminates N+1). */
    @Query("""
            select i.enrollment.id, i.currency, coalesce(sum(i.totalAmount), 0)
            from Invoice i
            where i.enrollment.term.id = :termId
            group by i.enrollment.id, i.currency
            """)
    List<Object[]> sumInvoicedByEnrollmentAndCurrencyForTerm(@Param("termId") Long termId);
}
