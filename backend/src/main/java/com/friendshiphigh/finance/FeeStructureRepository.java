package com.friendshiphigh.finance;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FeeStructureRepository extends JpaRepository<FeeStructure, Long> {

    @EntityGraph(attributePaths = {"term", "academicYear"})
    List<FeeStructure> findByTermIdOrderByCurrencyAscPriorityOrderAscIdAsc(Long termId);

    @EntityGraph(attributePaths = {"term", "academicYear"})
    List<FeeStructure> findAllByOrderByTermIdDescCurrencyAscPriorityOrderAscIdAsc();

    @EntityGraph(attributePaths = {"term", "academicYear"})
    List<FeeStructure> findByTermIdAndActiveTrueOrderByCurrencyAscPriorityOrderAscIdAsc(Long termId);

    /** Spring Data translates a null {@code formLevel} into {@code IS NULL}. */
    boolean existsByTermIdAndFormLevelAndCurrencyAndItemCodeAndActiveTrue(
            Long termId, Integer formLevel, Currency currency, String itemCode);
}
