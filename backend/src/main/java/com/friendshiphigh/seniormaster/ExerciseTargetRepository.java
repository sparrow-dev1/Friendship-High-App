package com.friendshiphigh.seniormaster;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExerciseTargetRepository extends JpaRepository<ExerciseTarget, Long> {

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "updatedBy"})
    List<ExerciseTarget> findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(Long termId);

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "updatedBy"})
    Optional<ExerciseTarget> findByTermIdAndSchoolClassIdAndSubjectId(Long termId, Long classId, Long subjectId);

    long countByTermId(Long termId);
}
