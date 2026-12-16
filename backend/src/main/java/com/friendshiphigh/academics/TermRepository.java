package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TermRepository extends JpaRepository<Term, Long> {

    @EntityGraph(attributePaths = {"academicYear"})
    Optional<Term> findByCurrentTrue();

    @EntityGraph(attributePaths = {"academicYear"})
    Optional<Term> findWithYearById(Long id);

    @EntityGraph(attributePaths = {"academicYear"})
    List<Term> findByAcademicYearIdOrderByStartDateAsc(Long academicYearId);

    @EntityGraph(attributePaths = {"academicYear"})
    List<Term> findAllByOrderByStartDateDesc();

    boolean existsByAcademicYearIdAndNameIgnoreCase(Long academicYearId, String name);
}
