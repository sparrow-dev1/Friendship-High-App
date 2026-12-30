package com.friendshiphigh.seniormaster;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SchoolPeriodRepository extends JpaRepository<SchoolPeriod, Long> {

    List<SchoolPeriod> findByOrderBySortOrderAscStartTimeAsc();

    List<SchoolPeriod> findBySchoolIdOrderBySortOrderAscStartTimeAsc(Long schoolId);

    Optional<SchoolPeriod> findByIdAndSchoolId(Long id, Long schoolId);

    void deleteBySchoolId(Long schoolId);
}
