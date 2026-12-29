package com.friendshiphigh.seniormaster;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TimetableSlotRepository extends JpaRepository<TimetableSlot, Long> {

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "secondarySubject", "teacher"})
    List<TimetableSlot> findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(
            Long termId);

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "secondarySubject", "teacher"})
    List<TimetableSlot> findByTermIdAndSchoolClassIdOrderByDayOfWeekAscPeriodNumberAsc(Long termId, Long classId);

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "secondarySubject", "teacher"})
    Optional<TimetableSlot> findByTermIdAndSchoolClassIdAndDayOfWeekAndPeriodNumber(
            Long termId, Long classId, String dayOfWeek, int periodNumber);

    @EntityGraph(attributePaths = {"schoolClass"})
    Optional<TimetableSlot> findByTermIdAndTeacherIdAndDayOfWeekAndPeriodNumber(
            Long termId, Long teacherId, String dayOfWeek, int periodNumber);

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "secondarySubject", "teacher"})
    List<TimetableSlot> findByTermIdAndTeacherIdOrderByDayOfWeekAscPeriodNumberAsc(Long termId, Long teacherId);

    @EntityGraph(attributePaths = {"term", "schoolClass", "subject", "secondarySubject", "teacher"})
    List<TimetableSlot> findByTermIdAndTeacherIdAndDayOfWeekOrderByPeriodNumberAsc(
            Long termId, Long teacherId, String dayOfWeek);

    void deleteByTermId(Long termId);
}
