-- V1: Core Identity, RBAC Permissions & Immutable Audit Trail

CREATE TABLE roles (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE, -- e.g., HEAD, DEPUTY_HEAD, BURSAR, TEACHER, PARENT, STUDENT
    description VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE permissions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL UNIQUE, -- e.g., FINANCE_VERIFY_PAYMENT, MARKS_ENTER, STUDENT_REGISTER
    description VARCHAR(255)
);

CREATE TABLE role_permissions (
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_roles (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

-- Permanent CCTV log for S.D.C. and Ministry audits
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_user_id BIGINT REFERENCES users(id),
    action VARCHAR(100) NOT NULL,       -- e.g., PAYMENT_VERIFIED, MARK_UPDATED
    entity_name VARCHAR(100) NOT NULL,  -- e.g., payments, marks
    entity_id VARCHAR(100) NOT NULL,
    details JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Seed the core Friendship High roles from your proposal
INSERT INTO roles (name, description) VALUES
    ('HEAD', 'Overall school administration'),
    ('DEPUTY_HEAD', 'Administrative oversight'),
    ('SENIOR_MASTER', 'Academic administration'),
    ('SENIOR_WOMAN', 'Student welfare and administration'),
    ('HOD', 'Head of Department'),
    ('BURSAR', 'School fees and financial records'),
    ('SDC', 'School Development Committee oversight'),
    ('GOVERNMENT', 'Ministry approved read-only oversight'),
    ('TEACHER', 'Marks entry and class attendance'),
    ('PARENT', 'Parent portal access to linked children'),
    ('STUDENT', 'Student portal access to own records');