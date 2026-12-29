-- V13: Paynow Transactions (Isolated USD & ZiG) and Executive/Bursar POP Notifications

CREATE SEQUENCE IF NOT EXISTS paynow_pop_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS paynow_transactions (
    id BIGSERIAL PRIMARY KEY,
    reference VARCHAR(80) NOT NULL UNIQUE,
    paynow_reference VARCHAR(120),
    poll_url TEXT,
    redirect_url TEXT,
    student_id BIGINT REFERENCES students(id) ON DELETE RESTRICT,
    enrollment_id BIGINT REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_full_name VARCHAR(150) NOT NULL,
    student_code VARCHAR(50) NOT NULL,
    class_name VARCHAR(100) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_method VARCHAR(30) NOT NULL,
    phone_or_email VARCHAR(150) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    receipt_number VARCHAR(50) UNIQUE,
    payment_id BIGINT REFERENCES payments(id) ON DELETE SET NULL,
    initiated_by BIGINT NOT NULL REFERENCES users(id),
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_paynow_currency CHECK (currency IN ('USD', 'ZiG')),
    CONSTRAINT chk_paynow_amount CHECK (amount > 0),
    CONSTRAINT chk_paynow_status CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_paynow_tx_student ON paynow_transactions (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_paynow_tx_initiated_by ON paynow_transactions (initiated_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_paynow_tx_status ON paynow_transactions (status);

CREATE TABLE IF NOT EXISTS role_notifications (
    id BIGSERIAL PRIMARY KEY,
    target_role VARCHAR(30) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    reference VARCHAR(80),
    receipt_number VARCHAR(50),
    currency VARCHAR(3),
    amount NUMERIC(12, 2),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_role_notifications_target ON role_notifications (target_role, created_at DESC);
