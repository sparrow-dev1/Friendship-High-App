-- V20: School Initials, Multi-Tenant Terms & Targets, Staff Performance Reminders, and Platform Defaults

-- 1. Add required uppercase school initials (e.g. FHS) to schools table
ALTER TABLE schools
    ADD COLUMN IF NOT EXISTS initials VARCHAR(10);

UPDATE schools
SET initials = 'FHS'
WHERE registration_number = 'FHS-ZW-001' OR lower(name) = 'friendship high school';

UPDATE schools
SET initials = COALESCE(
    NULLIF(
        LEFT(
            UPPER(REGEXP_REPLACE(
                ARRAY_TO_STRING(
                    ARRAY(
                        SELECT LEFT(word, 1)
                        FROM REGEXP_SPLIT_TO_TABLE(TRIM(name), '\s+') AS word
                        WHERE LENGTH(word) > 0
                    ),
                    ''
                ),
                '[^A-Z0-9]', '', 'g'
            )),
            10
        ),
        ''
    ),
    'SCH'
)
WHERE initials IS NULL OR LENGTH(TRIM(initials)) < 2;

UPDATE schools
SET initials = CASE
    WHEN LENGTH(TRIM(initials)) = 1 THEN UPPER(TRIM(initials)) || 'S'
    ELSE LEFT(UPPER(REGEXP_REPLACE(TRIM(initials), '[^A-Za-z0-9]', '', 'g')), 10)
END;

ALTER TABLE schools
    ALTER COLUMN initials SET NOT NULL;

ALTER TABLE schools
    DROP CONSTRAINT IF EXISTS chk_schools_initials,
    ADD CONSTRAINT chk_schools_initials
        CHECK (initials ~ '^[A-Z0-9]{2,10}$');

-- 2. Platform-wide onboarding defaults on platform_settings
ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS default_geofence_radius_meters INTEGER NOT NULL DEFAULT 150,
    ADD COLUMN IF NOT EXISTS default_primary_color VARCHAR(7) NOT NULL DEFAULT '#DC2626';

UPDATE platform_settings
SET default_geofence_radius_meters = COALESCE(default_geofence_radius_meters, 150),
    default_primary_color = COALESCE(NULLIF(TRIM(default_primary_color), ''), '#DC2626');

-- 3. Ensure DEPUTY and SENIOR_TEACHER roles exist alongside existing roles
INSERT INTO roles (name, description)
VALUES
    ('DEPUTY', 'Deputy School Head — shared school leadership and daily operations'),
    ('SENIOR_TEACHER', 'Senior Teacher — academic schedules, targets, and staff mentorship')
ON CONFLICT (name) DO NOTHING;

-- 4. Multi-tenant scoping & lock support for academic_years and terms
ALTER TABLE academic_years
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE;

ALTER TABLE academic_years
    DROP CONSTRAINT IF EXISTS academic_years_year_name_key;

ALTER TABLE terms
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE;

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
        UPDATE academic_years SET school_id = v_default_school_id WHERE school_id IS NULL;
        UPDATE terms SET school_id = v_default_school_id WHERE school_id IS NULL;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_years_school_year_name
    ON academic_years (school_id, year_name);
CREATE INDEX IF NOT EXISTS idx_academic_years_school ON academic_years (school_id);
CREATE INDEX IF NOT EXISTS idx_terms_school ON terms (school_id);

-- 5. Tenant-scoped school & class academic targets (Pass Rate %, Attendance %, Exercises %)
CREATE TABLE IF NOT EXISTS school_targets (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    class_id BIGINT REFERENCES classes(id) ON DELETE CASCADE,
    pass_rate_target_pct INTEGER NOT NULL DEFAULT 70,
    attendance_target_pct INTEGER NOT NULL DEFAULT 90,
    exercise_target_pct INTEGER NOT NULL DEFAULT 80,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_school_targets_pcts CHECK (
        pass_rate_target_pct BETWEEN 1 AND 100
        AND attendance_target_pct BETWEEN 1 AND 100
        AND exercise_target_pct BETWEEN 1 AND 100
    )
);

CREATE INDEX IF NOT EXISTS idx_school_targets_school_class
    ON school_targets (school_id, class_id);

-- 6. Tenant-scoped staff performance & late-marks in-app reminders
CREATE TABLE IF NOT EXISTS staff_reminders (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'PERFORMANCE',
    subject VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_reminders_recipient
    ON staff_reminders (recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_reminders_school
    ON staff_reminders (school_id, created_at DESC);
