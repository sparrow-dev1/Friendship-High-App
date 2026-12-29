-- V15: Self-Service Password Reset Tokens & 7 AM Rush Performance Indexes

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reset_code VARCHAR(12) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_code
    ON password_reset_tokens (user_id, reset_code)
    WHERE used = FALSE;

-- Fast composite indexes for 7 AM morning rush (200+ concurrent logins & register saves)
CREATE INDEX IF NOT EXISTS idx_attendance_records_date_enrollment
    ON attendance_records (attendance_date, enrollment_id);

CREATE INDEX IF NOT EXISTS idx_assessments_term_created_at
    ON assessments (term_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_timetable_slots_term_teacher_day
    ON timetable_slots (term_id, teacher_id, day_of_week, period_number);

CREATE INDEX IF NOT EXISTS idx_users_lower_username
    ON users (lower(username));
