-- V16: Phone number login, ADMIN role & System Administrator account, and Staff Support / Password Reset Queue

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(30);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_phone_number
    ON users (phone_number)
    WHERE phone_number IS NOT NULL AND phone_number <> '';

-- Add dedicated ADMIN role (separate from School Head)
INSERT INTO roles (name, description)
VALUES ('ADMIN', 'System Administrator - manages user accounts, password resets, and staff support issues')
ON CONFLICT (name) DO NOTHING;

-- Seed initial System Administrator account (username: sysadmin, phone: 0770000000, same initial password as V2 admin)
INSERT INTO users (username, email, phone_number, password_hash, full_name, is_active)
VALUES (
    'sysadmin',
    'sysadmin@friendshiphigh.ac.zw',
    '0770000000',
    '$2a$12$Ar.8aNjftda7htjklno3p.ZKOo1835chRJ21xGOvO1eo1js9vzxP6',
    'System Administrator',
    TRUE
)
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'ADMIN'
WHERE u.username = 'sysadmin'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- Staff Support Issues & Admin-Managed Password Reset Queue
CREATE TABLE IF NOT EXISTS support_requests (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    request_type VARCHAR(30) NOT NULL DEFAULT 'SUPPORT_ISSUE',
    requester_identifier VARCHAR(150) NOT NULL,
    requester_name VARCHAR(150),
    category VARCHAR(60) NOT NULL DEFAULT 'GENERAL',
    subject VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    resolution_note TEXT,
    resolved_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_requests_status_created
    ON support_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_requests_type_status
    ON support_requests (request_type, status);
