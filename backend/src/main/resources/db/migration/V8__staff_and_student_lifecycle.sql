-- V8: Soft-Lifecycle Management for Staff (incl. Student Teachers) & Transferring Students
-- Strictly NO hard deletes: preserves historical marks, daily registers, and USD/ZiG receipts.

ALTER TABLE teacher_profiles
    ADD COLUMN IF NOT EXISTS employment_type VARCHAR(30) NOT NULL DEFAULT 'PERMANENT',
    ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS end_date DATE NULL,
    ADD COLUMN IF NOT EXISTS mentor_staff_id BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS institution VARCHAR(150) NULL;

ALTER TABLE teacher_profiles
    DROP CONSTRAINT IF EXISTS chk_teacher_profiles_employment_type,
    ADD CONSTRAINT chk_teacher_profiles_employment_type
        CHECK (employment_type IN ('PERMANENT', 'CONTRACT', 'STUDENT_TEACHER'));

ALTER TABLE teacher_profiles
    DROP CONSTRAINT IF EXISTS chk_teacher_profiles_status,
    ADD CONSTRAINT chk_teacher_profiles_status
        CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'TRANSFERRED', 'RESIGNED', 'RETIRED', 'COMPLETED'));

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_status ON teacher_profiles (status);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_employment_type ON teacher_profiles (employment_type);

ALTER TABLE students
    ADD COLUMN IF NOT EXISTS transfer_school VARCHAR(200) NULL,
    ADD COLUMN IF NOT EXISTS effective_date DATE NULL;

ALTER TABLE students
    DROP CONSTRAINT IF EXISTS chk_students_status,
    ADD CONSTRAINT chk_students_status
        CHECK (status IN ('ACTIVE', 'TRANSFERRED_OUT', 'GRADUATED', 'WITHDRAWN'));

CREATE INDEX IF NOT EXISTS idx_students_status ON students (status);
