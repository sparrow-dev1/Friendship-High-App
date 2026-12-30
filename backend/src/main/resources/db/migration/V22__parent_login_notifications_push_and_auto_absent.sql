-- V22: Parent Phone Login, In-App Notifications, Expo Push Tokens, and 10:00 AM Auto-Absent Cutoff

-- 1. Expo push token on users
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS expo_push_token VARCHAR(255);

-- 2. Auto-marked flags on student and staff attendance
ALTER TABLE attendance_records
    ADD COLUMN IF NOT EXISTS auto_marked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE staff_attendance_checkins
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'PRESENT',
    ADD COLUMN IF NOT EXISTS auto_marked BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Tenant-scoped in-app & push notifications
CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE,
    recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(40) NOT NULL DEFAULT 'REMINDER',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_notifications_type CHECK (
        type IN ('REMINDER', 'LATE_MARKS', 'REGISTER_ALERT', 'ATTENDANCE_ALERT', 'SYSTEM')
    )
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
    ON notifications (recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_school
    ON notifications (school_id, created_at DESC);
