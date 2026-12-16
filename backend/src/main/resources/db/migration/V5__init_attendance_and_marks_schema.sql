-- V5: Daily Attendance, Weighted Exam Marks, HOD Approval Workflows & Term Report Cards

-- ---------------------------------------------------------------------------
-- Daily attendance records: one record per student enrollment per date
-- ---------------------------------------------------------------------------
CREATE TABLE attendance_records (
    id BIGSERIAL PRIMARY KEY,
    enrollment_id BIGINT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    attendance_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL,
    remarks VARCHAR(255),
    recorded_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_attendance_records_enrollment_date UNIQUE (enrollment_id, attendance_date),
    CONSTRAINT chk_attendance_records_status CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED'))
);

CREATE INDEX idx_attendance_records_date ON attendance_records (attendance_date);
CREATE INDEX idx_attendance_records_status ON attendance_records (status);
CREATE INDEX idx_attendance_records_enrollment_status ON attendance_records (enrollment_id, status);

-- ---------------------------------------------------------------------------
-- Assessments: weighted coursework/exam components per term, class & subject
-- ---------------------------------------------------------------------------
CREATE TABLE assessments (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    assessment_type VARCHAR(30) NOT NULL,
    max_score NUMERIC(6, 2) NOT NULL,
    weight_percentage NUMERIC(5, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_by BIGINT NOT NULL REFERENCES users(id),
    approved_by BIGINT NULL REFERENCES users(id),
    approved_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_assessments_type CHECK (assessment_type IN ('COURSEWORK', 'MID_TERM', 'END_OF_TERM_PAPER', 'PRACTICAL')),
    CONSTRAINT chk_assessments_max_score CHECK (max_score > 0),
    CONSTRAINT chk_assessments_weight_percentage CHECK (weight_percentage > 0 AND weight_percentage <= 100),
    CONSTRAINT chk_assessments_status CHECK (status IN ('DRAFT', 'SUBMITTED', 'HOD_APPROVED', 'PUBLISHED'))
);

CREATE INDEX idx_assessments_term_class_subject ON assessments (term_id, class_id, subject_id);
CREATE INDEX idx_assessments_status ON assessments (status);
CREATE INDEX idx_assessments_academic_year ON assessments (academic_year_id);

-- ---------------------------------------------------------------------------
-- Student marks: one raw score (or absent flag) per assessment & enrollment
-- ---------------------------------------------------------------------------
CREATE TABLE student_marks (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    enrollment_id BIGINT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    raw_score NUMERIC(6, 2) NULL,
    is_absent BOOLEAN NOT NULL DEFAULT FALSE,
    teacher_comment VARCHAR(500),
    entered_by BIGINT NOT NULL REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_marks_assessment_enrollment UNIQUE (assessment_id, enrollment_id),
    CONSTRAINT chk_student_marks_raw_score CHECK (raw_score IS NULL OR raw_score >= 0),
    CONSTRAINT chk_student_marks_absent_score CHECK (NOT is_absent OR raw_score IS NULL)
);

CREATE INDEX idx_student_marks_enrollment ON student_marks (enrollment_id);
CREATE INDEX idx_student_marks_assessment ON student_marks (assessment_id);

-- ---------------------------------------------------------------------------
-- Term report comments per enrollment
-- ---------------------------------------------------------------------------
CREATE TABLE term_report_comments (
    id BIGSERIAL PRIMARY KEY,
    enrollment_id BIGINT UNIQUE NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    form_teacher_comment TEXT,
    head_comment TEXT,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
