-- V10: Senior Master Exercise Targets (Weekly/Monthly/Termly) & Master Timetable Slots

CREATE TABLE exercise_targets (
    id BIGSERIAL PRIMARY KEY,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    weekly_target INTEGER NOT NULL DEFAULT 3,
    monthly_target INTEGER NOT NULL DEFAULT 12,
    termly_target INTEGER NOT NULL DEFAULT 36,
    updated_by BIGINT REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exercise_targets_term_class_subject UNIQUE (term_id, class_id, subject_id),
    CONSTRAINT chk_exercise_targets_positive CHECK (weekly_target > 0 AND monthly_target > 0 AND termly_target > 0)
);

CREATE INDEX idx_exercise_targets_term ON exercise_targets (term_id);
CREATE INDEX idx_exercise_targets_class_subject ON exercise_targets (class_id, subject_id);

CREATE TABLE timetable_slots (
    id BIGSERIAL PRIMARY KEY,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    day_of_week VARCHAR(15) NOT NULL,
    period_number INTEGER NOT NULL,
    room VARCHAR(50),
    updated_by BIGINT REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_timetable_slot_term_class_day_period UNIQUE (term_id, class_id, day_of_week, period_number),
    CONSTRAINT chk_timetable_day CHECK (day_of_week IN ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY')),
    CONSTRAINT chk_timetable_period CHECK (period_number BETWEEN 1 AND 10)
);

CREATE INDEX idx_timetable_slots_term_class ON timetable_slots (term_id, class_id);
CREATE INDEX idx_timetable_slots_teacher ON timetable_slots (teacher_id);
