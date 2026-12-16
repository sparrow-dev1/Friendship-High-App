package com.friendshiphigh.academics;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SchoolClassRepository extends JpaRepository<SchoolClass, Long> {

    List<SchoolClass> findByActiveTrueOrderByFormLevelAscStreamNameAsc();

    List<SchoolClass> findAllByOrderByFormLevelAscStreamNameAsc();

    boolean existsByDisplayNameIgnoreCase(String displayName);
}
