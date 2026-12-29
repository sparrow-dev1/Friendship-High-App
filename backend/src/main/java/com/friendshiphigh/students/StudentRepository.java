package com.friendshiphigh.students;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StudentRepository extends JpaRepository<Student, Long> {

    @EntityGraph(attributePaths = {"guardians", "guardians.parent"})
    Optional<Student> findWithGuardiansById(Long id);

    @EntityGraph(attributePaths = {"guardians", "guardians.parent"})
    Optional<Student> findWithGuardiansByAdmissionNumber(String admissionNumber);

    Optional<Student> findByAdmissionNumber(String admissionNumber);

    Optional<Student> findTopByAdmissionNumberStartingWithOrderByAdmissionNumberDesc(String prefix);

    @EntityGraph(attributePaths = {"guardians", "guardians.parent"})
    List<Student> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"guardians", "guardians.parent"})
    List<Student> findByStatusOrderByLastNameAscFirstNameAsc(String status);

    @EntityGraph(attributePaths = {"guardians", "guardians.parent"})
    List<Student> findBySchoolIdOrderByLastNameAscFirstNameAsc(Long schoolId);
}
