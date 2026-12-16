package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AcademicYearRepository extends JpaRepository<AcademicYear, Long> {

    Optional<AcademicYear> findByCurrentTrue();

    Optional<AcademicYear> findByYearName(String yearName);

    boolean existsByYearName(String yearName);

    List<AcademicYear> findAllByOrderByStartDateDesc();
}
