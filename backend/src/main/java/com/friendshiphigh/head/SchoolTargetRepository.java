package com.friendshiphigh.head;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SchoolTargetRepository extends JpaRepository<SchoolTarget, Long> {

    Optional<SchoolTarget> findFirstBySchoolClassIsNullOrderByIdAsc();

    Optional<SchoolTarget> findFirstBySchoolClassIdOrderByIdAsc(Long classId);

    @EntityGraph(attributePaths = {"schoolClass"})
    List<SchoolTarget> findAllByOrderByIdAsc();
}
