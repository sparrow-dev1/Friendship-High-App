-- V23: Per-school Bell Schedule (school_periods) and timetable_slots.period_id FK

CREATE TABLE IF NOT EXISTS school_periods (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    label VARCHAR(60) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    period_type VARCHAR(20) NOT NULL DEFAULT 'LESSON',
    sort_order INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_school_periods_type CHECK (period_type IN ('LESSON', 'BREAK', 'LUNCH', 'ASSEMBLY', 'FREE')),
    CONSTRAINT chk_school_periods_time CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_school_periods_school_sort
    ON school_periods (school_id, sort_order, start_time);

-- Link timetable_slots to school_periods and allow > 10 periods per school
ALTER TABLE timetable_slots
    ADD COLUMN IF NOT EXISTS period_id BIGINT REFERENCES school_periods(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_timetable_slots_period_id
    ON timetable_slots (period_id);

ALTER TABLE timetable_slots
    DROP CONSTRAINT IF EXISTS chk_timetable_period;

ALTER TABLE timetable_slots
    ADD CONSTRAINT chk_timetable_period CHECK (period_number >= 1);

-- Seed default bell schedule for existing schools that do not yet have school_periods
INSERT INTO school_periods (school_id, label, start_time, end_time, period_type, sort_order)
SELECT s.id, p.label, p.start_time, p.end_time, p.period_type, p.sort_order
FROM schools s
CROSS JOIN (
    VALUES
        ('Period 1', TIME '07:15', TIME '07:45', 'LESSON', 1),
        ('Period 2', TIME '07:45', TIME '08:20', 'LESSON', 2),
        ('Period 3', TIME '08:20', TIME '08:55', 'LESSON', 3),
        ('Period 4', TIME '08:55', TIME '09:30', 'LESSON', 4),
        ('Period 5', TIME '09:30', TIME '10:05', 'LESSON', 5),
        ('Break',    TIME '10:05', TIME '10:40', 'BREAK',  6),
        ('Period 6', TIME '10:40', TIME '11:10', 'LESSON', 7),
        ('Period 7', TIME '11:10', TIME '11:45', 'LESSON', 8),
        ('Period 8', TIME '11:45', TIME '12:20', 'LESSON', 9),
        ('Period 9', TIME '12:20', TIME '12:55', 'LESSON', 10)
) AS p(label, start_time, end_time, period_type, sort_order)
WHERE NOT EXISTS (
    SELECT 1 FROM school_periods sp WHERE sp.school_id = s.id
);

-- Backfill period_id on existing timetable_slots by matching lesson order (1..9) within the same school
WITH numbered_lessons AS (
    SELECT
        id,
        school_id,
        ROW_NUMBER() OVER (PARTITION BY school_id ORDER BY sort_order, start_time) AS lesson_num
    FROM school_periods
    WHERE period_type IN ('LESSON', 'FREE')
)
UPDATE timetable_slots ts
SET period_id = nl.id
FROM numbered_lessons nl
WHERE ts.period_id IS NULL
  AND ts.school_id = nl.school_id
  AND ts.period_number = nl.lesson_num;
