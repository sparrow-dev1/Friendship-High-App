package com.friendshiphigh.attendance;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface StaffAttendanceCheckinRepository extends JpaRepository<StaffAttendanceCheckin, Long> {

    Optional<StaffAttendanceCheckin> findByUserIdAndCheckinDate(Long userId, LocalDate checkinDate);

    @EntityGraph(attributePaths = {"user"})
    List<StaffAttendanceCheckin> findByCheckinDateOrderByCheckedInAtDesc(LocalDate checkinDate);
}
