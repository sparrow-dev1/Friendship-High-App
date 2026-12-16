-- V3: School Structure, People (Students, Parents, Teachers), and Enrollments

CREATE TABLE academic_years (
    id BIGSERIAL PRIMARY KEY,
    year_name VARCHAR(20) NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE terms (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    name VARCHAR(50) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_terms_year_name UNIQUE (academic_year_id, name)
);

CREATE TABLE classes (
    id BIGSERIAL PRIMARY KEY,
    form_level INTEGER NOT NULL,
    stream_name VARCHAR(50) NOT NULL,
    display_name VARCHAR(100) NOT NULL UNIQUE,
    capacity INTEGER NOT NULL DEFAULT 40,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE subjects (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    department VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE students (
    id BIGSERIAL PRIMARY KEY,
    admission_number VARCHAR(30) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    date_of_birth DATE,
    gender VARCHAR(20),
    national_id VARCHAR(50),
    address VARCHAR(255),
    medical_notes TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
    user_id BIGINT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE parents (
    id BIGSERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone_primary VARCHAR(30) NOT NULL,
    phone_secondary VARCHAR(30),
    email VARCHAR(150),
    national_id VARCHAR(50),
    address VARCHAR(255),
    occupation VARCHAR(100),
    user_id BIGINT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE student_guardians (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    parent_id BIGINT NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
    relationship VARCHAR(30) NOT NULL,
    is_primary_contact BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (student_id, parent_id)
);

CREATE TABLE teacher_profiles (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    employee_number VARCHAR(50) UNIQUE,
    phone VARCHAR(30),
    department VARCHAR(100),
    specialization VARCHAR(150),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE teacher_allocations (
    id BIGSERIAL PRIMARY KEY,
    teacher_id BIGINT NOT NULL REFERENCES teacher_profiles(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    CONSTRAINT uq_teacher_allocations UNIQUE (teacher_id, class_id, subject_id, academic_year_id)
);

CREATE TABLE enrollments (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'ENROLLED',
    enrolled_date DATE NOT NULL DEFAULT CURRENT_DATE,
    remarks VARCHAR(255),
    CONSTRAINT uq_enrollments_student_term UNIQUE (student_id, term_id)
);

-- Indexes for common lookups and reporting
CREATE INDEX idx_terms_academic_year_id ON terms(academic_year_id);
CREATE INDEX idx_students_status ON students(status);
CREATE INDEX idx_students_last_name ON students(last_name);
CREATE INDEX idx_student_guardians_parent_id ON student_guardians(parent_id);
CREATE INDEX idx_teacher_allocations_class_year ON teacher_allocations(class_id, academic_year_id);
CREATE INDEX idx_enrollments_term_class ON enrollments(term_id, class_id);
CREATE INDEX idx_enrollments_student_id ON enrollments(student_id);

-- Seed 2026 academic year
INSERT INTO academic_years (year_name, start_date, end_date, is_current)
VALUES ('2026', DATE '2026-01-12', DATE '2026-12-04', TRUE)
ON CONFLICT (year_name) DO NOTHING;

-- Seed Term 1 (active), Term 2, Term 3 for 2026
INSERT INTO terms (academic_year_id, name, start_date, end_date, is_current)
SELECT ay.id, v.name, v.start_date, v.end_date, v.is_current
FROM academic_years ay
CROSS JOIN (
    VALUES
        ('Term 1', DATE '2026-01-12', DATE '2026-04-02', TRUE),
        ('Term 2', DATE '2026-05-04', DATE '2026-08-07', FALSE),
        ('Term 3', DATE '2026-09-07', DATE '2026-12-04', FALSE)
) AS v(name, start_date, end_date, is_current)
WHERE ay.year_name = '2026'
ON CONFLICT (academic_year_id, name) DO NOTHING;

-- Seed sample classes
INSERT INTO classes (form_level, stream_name, display_name, capacity, is_active)
VALUES
    (1, 'A', 'Form 1A', 40, TRUE),
    (1, 'B', 'Form 1B', 40, TRUE),
    (2, 'A', 'Form 2A', 40, TRUE),
    (3, 'A', 'Form 3A', 40, TRUE),
    (4, 'A', 'Form 4A', 40, TRUE),
    (5, 'Sciences', 'Lower 6 Sciences', 35, TRUE),
    (5, 'Commercials', 'Lower 6 Commercials', 35, TRUE)
ON CONFLICT (display_name) DO NOTHING;
