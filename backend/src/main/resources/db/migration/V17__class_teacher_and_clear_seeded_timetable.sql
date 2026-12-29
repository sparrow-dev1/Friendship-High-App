-- V17: Add direct Class Teacher assignment on classes and clear pre-seeded V11 timetable slots

ALTER TABLE classes
    ADD COLUMN IF NOT EXISTS class_teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_classes_class_teacher
    ON classes (class_teacher_id)
    WHERE class_teacher_id IS NOT NULL;

-- Remove hardcoded/pre-seeded V11 timetable slots (only those never edited/uploaded by a user)
DELETE FROM timetable_slots
WHERE updated_by IS NULL AND teacher_id IS NULL;
