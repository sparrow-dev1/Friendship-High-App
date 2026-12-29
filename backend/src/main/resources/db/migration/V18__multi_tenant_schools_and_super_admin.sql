-- V18: Multi-Tenant SaaS Upgrade — Schools table, school_id isolation, SUPER_ADMIN role, and Platform Controls

-- 1. Schools (Tenant Registry)
CREATE TABLE IF NOT EXISTS schools (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    registration_number VARCHAR(60) UNIQUE,
    school_type VARCHAR(30) NOT NULL DEFAULT 'HIGH_SCHOOL',
    location VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    max_users INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_schools_type CHECK (school_type IN ('PRIMARY', 'HIGH_SCHOOL')),
    CONSTRAINT chk_schools_status CHECK (status IN ('ACTIVE', 'TRIAL', 'INACTIVE'))
);

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools (status);
CREATE INDEX IF NOT EXISTS idx_schools_name ON schools (lower(name));

-- Seed default tenant "Friendship High School" for existing single-school MVP records
INSERT INTO schools (name, registration_number, school_type, location, status)
SELECT 'Friendship High School', 'FHS-ZW-001', 'HIGH_SCHOOL', 'Harare, Zimbabwe', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM schools WHERE registration_number = 'FHS-ZW-001' OR lower(name) = 'friendship high school'
);

-- 2. Platform-wide Super Admin controls (singleton row id = 1)
CREATE TABLE IF NOT EXISTS platform_settings (
    id BIGINT PRIMARY KEY DEFAULT 1,
    maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
    maintenance_banner VARCHAR(500),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_platform_settings_singleton CHECK (id = 1)
);

INSERT INTO platform_settings (id, maintenance_mode, maintenance_banner)
VALUES (1, FALSE, 'Scheduled platform maintenance is currently in progress.')
ON CONFLICT (id) DO NOTHING;

-- 3. SUPER_ADMIN role & sysadmin upgrade
INSERT INTO roles (name, description)
VALUES ('SUPER_ADMIN', 'Platform Super Administrator — system owner across all tenant schools')
ON CONFLICT (name) DO NOTHING;

-- Grant SUPER_ADMIN to sysadmin
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'SUPER_ADMIN'
WHERE u.username = 'sysadmin'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 4. Add school_id to users and school-scoped tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE RESTRICT;
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL';
ALTER TABLE departments ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE students ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE teacher_profiles ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE teacher_allocations ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE head_folders ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE head_documents ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE RESTRICT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE RESTRICT;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE RESTRICT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE student_marks ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE exercise_targets ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE timetable_slots ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE department_reports ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE paynow_transactions ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE RESTRICT;
ALTER TABLE role_notifications ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE SET NULL;

-- 5. Backfill all existing school records to the default "Friendship High School" tenant,
--    while keeping SUPER_ADMIN / platform ADMIN (sysadmin) strictly with school_id = NULL.
DO $$
DECLARE
    v_default_school_id BIGINT;
BEGIN
    SELECT id INTO v_default_school_id
    FROM schools
    WHERE registration_number = 'FHS-ZW-001' OR lower(name) = 'friendship high school'
    ORDER BY id ASC
    LIMIT 1;

    IF v_default_school_id IS NOT NULL THEN
        -- Backfill school users (exclude SUPER_ADMIN and pure platform ADMIN accounts)
        UPDATE users u
        SET school_id = v_default_school_id
        WHERE u.school_id IS NULL
          AND u.username <> 'sysadmin'
          AND NOT EXISTS (
              SELECT 1
              FROM user_roles ur
              JOIN roles r ON r.id = ur.role_id
              WHERE ur.user_id = u.id
                AND r.name IN ('SUPER_ADMIN', 'ADMIN')
          );

        -- Ensure SUPER_ADMIN users strictly have school_id = NULL
        UPDATE users u
        SET school_id = NULL
        WHERE u.username = 'sysadmin'
           OR EXISTS (
               SELECT 1
               FROM user_roles ur
               JOIN roles r ON r.id = ur.role_id
               WHERE ur.user_id = u.id
                 AND r.name = 'SUPER_ADMIN'
           );

        UPDATE support_requests SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE departments SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE classes SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE students SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE parents SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE teacher_profiles SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE teacher_allocations SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE enrollments SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE head_folders SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE head_documents SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE fee_structures SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE invoices SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE payments SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE receipts SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE attendance_records SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE assessments SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE student_marks SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE exercise_targets SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE timetable_slots SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE department_reports SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE paynow_transactions SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE role_notifications SET school_id = v_default_school_id WHERE school_id IS NULL;
    END IF;
END $$;

-- 6. Replace single-school global UNIQUE constraints with tenant-scoped (school_id, ...) constraints
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_display_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_school_display_name
    ON classes (school_id, display_name);

ALTER TABLE departments DROP CONSTRAINT IF EXISTS departments_code_key;
ALTER TABLE departments DROP CONSTRAINT IF EXISTS departments_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_school_code
    ON departments (school_id, code);
CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_school_name
    ON departments (school_id, name);

ALTER TABLE head_folders DROP CONSTRAINT IF EXISTS head_folders_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_head_folders_school_name
    ON head_folders (school_id, lower(name));

ALTER TABLE students DROP CONSTRAINT IF EXISTS students_admission_number_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_school_admission_number
    ON students (school_id, admission_number);

ALTER TABLE teacher_profiles DROP CONSTRAINT IF EXISTS teacher_profiles_employee_number_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_profiles_school_employee_number
    ON teacher_profiles (school_id, employee_number)
    WHERE employee_number IS NOT NULL;

DROP INDEX IF EXISTS uq_fee_structures_active_item;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_structures_school_active_item
    ON fee_structures (school_id, term_id, COALESCE(form_level, 0), currency, item_code)
    WHERE is_active;

-- 7. Tenant lookup indexes for fast multi-school queries
CREATE INDEX IF NOT EXISTS idx_users_school_id ON users (school_id);
CREATE INDEX IF NOT EXISTS idx_support_requests_school_status ON support_requests (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_classes_school_id ON classes (school_id);
CREATE INDEX IF NOT EXISTS idx_students_school_id ON students (school_id, status);
CREATE INDEX IF NOT EXISTS idx_parents_school_id ON parents (school_id);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_school_id ON teacher_profiles (school_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_school_term ON enrollments (school_id, term_id);
CREATE INDEX IF NOT EXISTS idx_head_folders_school_scope ON head_folders (school_id, scope);
CREATE INDEX IF NOT EXISTS idx_payments_school_status ON payments (school_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_school_id ON invoices (school_id);
CREATE INDEX IF NOT EXISTS idx_assessments_school_term ON assessments (school_id, term_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_school_date ON attendance_records (school_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_timetable_slots_school_term ON timetable_slots (school_id, term_id);
CREATE INDEX IF NOT EXISTS idx_exercise_targets_school_term ON exercise_targets (school_id, term_id);
CREATE INDEX IF NOT EXISTS idx_paynow_tx_school_id ON paynow_transactions (school_id);
CREATE INDEX IF NOT EXISTS idx_role_notifications_school_role ON role_notifications (school_id, target_role, created_at DESC);

