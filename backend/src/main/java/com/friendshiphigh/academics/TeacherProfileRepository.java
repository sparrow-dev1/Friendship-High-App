package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TeacherProfileRepository extends JpaRepository<TeacherProfile, Long> {

    @EntityGraph(attributePaths = {"user", "mentorStaff"})
    List<TeacherProfile> findAllByOrderByIdAsc();

    @EntityGraph(attributePaths = {"user", "mentorStaff"})
    List<TeacherProfile> findBySchoolIdOrderByIdAsc(Long schoolId);

    @EntityGraph(attributePaths = {"user", "mentorStaff"})
    List<TeacherProfile> findByActiveTrueOrderByIdAsc();

    @EntityGraph(attributePaths = {"user", "mentorStaff"})
    Optional<TeacherProfile> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    boolean existsByEmployeeNumber(String employeeNumber);
}
