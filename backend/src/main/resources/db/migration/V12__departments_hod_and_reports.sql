-- V12: Departments, H.O.D. Assignment on Staff, and Department End-of-Term Reports

CREATE TABLE IF NOT EXISTS departments (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO departments (code, name, is_active)
VALUES
    ('SCIENCES', 'Sciences', TRUE),
    ('COMMERCIALS', 'Commercials', TRUE),
    ('HUMANITIES', 'Humanities', TRUE),
    ('LANGUAGES', 'Languages', TRUE),
    ('PRACTICALS', 'Practicals 1 & 2', TRUE),
    ('GUIDANCE', 'Guidance & Counseling', TRUE),
    ('SPORTS', 'Sports', TRUE)
ON CONFLICT DO NOTHING;

ALTER TABLE teacher_profiles
    ADD COLUMN IF NOT EXISTS department_id BIGINT REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_hod BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_department_id ON teacher_profiles (department_id);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_is_hod ON teacher_profiles (is_hod);

-- Backfill department_id from existing department text column
UPDATE teacher_profiles tp
SET department_id = d.id
FROM departments d
WHERE tp.department_id IS NULL
  AND tp.department IS NOT NULL
  AND (
      lower(trim(tp.department)) = lower(d.name)
      OR (lower(tp.department) LIKE '%science%' AND d.code = 'SCIENCES')
      OR (lower(tp.department) LIKE '%math%' AND d.code = 'SCIENCES')
      OR (lower(tp.department) LIKE '%commercial%' AND d.code = 'COMMERCIALS')
      OR (lower(tp.department) LIKE '%humanit%' AND d.code = 'HUMANITIES')
      OR (lower(tp.department) LIKE '%language%' AND d.code = 'LANGUAGES')
      OR (lower(tp.department) LIKE '%practical%' AND d.code = 'PRACTICALS')
      OR (lower(tp.department) LIKE '%guidance%' AND d.code = 'GUIDANCE')
      OR (lower(tp.department) LIKE '%sport%' AND d.code = 'SPORTS')
  );

-- Backfill is_hod = TRUE for any teacher whose user already has the HOD role
UPDATE teacher_profiles tp
SET is_hod = TRUE
WHERE EXISTS (
    SELECT 1
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = tp.user_id
      AND r.name = 'HOD'
);

-- Default any HOD without a department_id to Sciences so their oversight panel works immediately
UPDATE teacher_profiles tp
SET department_id = (SELECT id FROM departments WHERE code = 'SCIENCES' LIMIT 1),
    department = COALESCE(NULLIF(trim(tp.department), ''), 'Sciences')
WHERE tp.is_hod = TRUE
  AND tp.department_id IS NULL;

CREATE TABLE IF NOT EXISTS department_reports (
    id BIGSERIAL PRIMARY KEY,
    department_id BIGINT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    submitted_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title VARCHAR(180) NOT NULL,
    summary TEXT NOT NULL,
    recommendations TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_department_reports_dept_term ON department_reports (department_id, term_id);
