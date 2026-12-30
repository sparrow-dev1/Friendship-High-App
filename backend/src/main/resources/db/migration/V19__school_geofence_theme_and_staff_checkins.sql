-- V19: Tenant-Specific Geofenced Attendance Coordinates, Dynamic Primary Theme Color & Staff GPS Check-Ins

-- 1. Extend schools table with GPS geofence coordinates, radius, and brand primary_color
ALTER TABLE schools
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS geofence_radius_meters INTEGER NOT NULL DEFAULT 150,
    ADD COLUMN IF NOT EXISTS primary_color VARCHAR(7) NOT NULL DEFAULT '#DC2626';

-- Backfill existing rows with safe defaults; set default Friendship High School campus coords if unset
UPDATE schools
SET primary_color = COALESCE(NULLIF(trim(primary_color), ''), '#DC2626'),
    geofence_radius_meters = CASE
        WHEN geofence_radius_meters IS NULL OR geofence_radius_meters <= 0 THEN 150
        ELSE geofence_radius_meters
    END;

UPDATE schools
SET primary_color = '#DC2626',
    geofence_radius_meters = 150,
    latitude = COALESCE(latitude, -17.8292),
    longitude = COALESCE(longitude, 31.0522)
WHERE registration_number = 'FHS-ZW-001' OR lower(name) = 'friendship high school';

ALTER TABLE schools
    DROP CONSTRAINT IF EXISTS chk_schools_primary_color,
    ADD CONSTRAINT chk_schools_primary_color
        CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$');

ALTER TABLE schools
    DROP CONSTRAINT IF EXISTS chk_schools_geofence_radius,
    ADD CONSTRAINT chk_schools_geofence_radius
        CHECK (geofence_radius_meters > 0 AND geofence_radius_meters <= 10000);

ALTER TABLE schools
    DROP CONSTRAINT IF EXISTS chk_schools_coordinates,
    ADD CONSTRAINT chk_schools_coordinates
        CHECK (
            (latitude IS NULL OR (latitude >= -90.0 AND latitude <= 90.0))
            AND (longitude IS NULL OR (longitude >= -180.0 AND longitude <= 180.0))
        );

-- 2. Tenant-scoped daily teacher/staff GPS attendance check-ins
CREATE TABLE IF NOT EXISTS staff_attendance_checkins (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    checkin_date DATE NOT NULL,
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    distance_meters INTEGER,
    method VARCHAR(40) NOT NULL DEFAULT 'GPS_GEOFENCE',
    CONSTRAINT uq_staff_checkin_user_date UNIQUE (user_id, checkin_date)
);

CREATE INDEX IF NOT EXISTS idx_staff_checkins_school_date
    ON staff_attendance_checkins (school_id, checkin_date);
CREATE INDEX IF NOT EXISTS idx_staff_checkins_user_date
    ON staff_attendance_checkins (user_id, checkin_date);
