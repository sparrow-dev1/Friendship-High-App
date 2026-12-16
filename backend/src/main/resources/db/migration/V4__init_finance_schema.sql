-- V4: Dual-Currency (USD & ZiG) Finance Management with an immutable payment ledger
--
-- Ledger rules enforced at the database level:
--   * Every monetary value is NUMERIC (never floating point).
--   * Currencies are strictly 'USD' or 'ZiG' and are never mixed on one invoice.
--   * Payments are never deleted or edited; corrections are negative REVERSAL entries
--     linked to the original via reversed_payment_id.
--   * Receipt and invoice numbers come from PostgreSQL sequences, which are
--     collision-free under concurrent transactions.

-- Accounts clerks capture deposits; the Bursar/Head verify them.
INSERT INTO roles (name, description) VALUES
    ('ACCOUNTS_CLERK', 'Captures fee deposits for Bursar verification')
ON CONFLICT (name) DO NOTHING;

CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS receipt_number_seq START WITH 1 INCREMENT BY 1;

-- ---------------------------------------------------------------------------
-- Fee structures: the billable items per term (optionally per form level)
-- ---------------------------------------------------------------------------
CREATE TABLE fee_structures (
    id BIGSERIAL PRIMARY KEY,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
    term_id BIGINT NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
    form_level INTEGER NULL, -- NULL applies to all forms
    currency VARCHAR(3) NOT NULL,
    item_code VARCHAR(50) NOT NULL, -- e.g. TUITION, LEVY, SPORTS, EXAM_FEES
    description VARCHAR(150) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    priority_order INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_fee_structures_currency CHECK (currency IN ('USD', 'ZiG')),
    CONSTRAINT chk_fee_structures_amount CHECK (amount >= 0),
    CONSTRAINT chk_fee_structures_form_level CHECK (form_level IS NULL OR form_level BETWEEN 1 AND 6)
);

-- Only one active line per term / form level / currency / item code
CREATE UNIQUE INDEX uq_fee_structures_active_item
    ON fee_structures (term_id, COALESCE(form_level, 0), currency, item_code)
    WHERE is_active;
CREATE INDEX idx_fee_structures_term_active ON fee_structures (term_id, is_active);
CREATE INDEX idx_fee_structures_academic_year ON fee_structures (academic_year_id);

-- ---------------------------------------------------------------------------
-- Invoices: one per enrollment (i.e. per student per term) per currency
-- ---------------------------------------------------------------------------
CREATE TABLE invoices (
    id BIGSERIAL PRIMARY KEY,
    invoice_number VARCHAR(50) NOT NULL UNIQUE,
    enrollment_id BIGINT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    currency VARCHAR(3) NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'UNPAID',
    issued_date DATE NOT NULL,
    due_date DATE,
    created_by BIGINT REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invoices_enrollment_currency UNIQUE (enrollment_id, currency),
    CONSTRAINT chk_invoices_currency CHECK (currency IN ('USD', 'ZiG')),
    CONSTRAINT chk_invoices_total_amount CHECK (total_amount >= 0),
    CONSTRAINT chk_invoices_status CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID')),
    CONSTRAINT chk_invoices_due_date CHECK (due_date IS NULL OR due_date >= issued_date)
);

CREATE INDEX idx_invoices_status ON invoices (status);
CREATE INDEX idx_invoices_issued_date ON invoices (issued_date);

CREATE TABLE invoice_items (
    id BIGSERIAL PRIMARY KEY,
    invoice_id BIGINT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    fee_structure_id BIGINT REFERENCES fee_structures(id) ON DELETE RESTRICT,
    item_code VARCHAR(50) NOT NULL,
    description VARCHAR(150) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    priority_order INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT chk_invoice_items_amount CHECK (amount >= 0)
);

CREATE INDEX idx_invoice_items_invoice_priority ON invoice_items (invoice_id, priority_order);
CREATE INDEX idx_invoice_items_fee_structure ON invoice_items (fee_structure_id);

-- ---------------------------------------------------------------------------
-- Payments: append-only ledger of deposits and reversals
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    enrollment_id BIGINT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    invoice_id BIGINT REFERENCES invoices(id) ON DELETE RESTRICT,
    currency VARCHAR(3) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_method VARCHAR(30) NOT NULL, -- BANK_DEPOSIT, ZIPIT, ECOCASH, POS_SWIPE, REVERSAL
    bank_name VARCHAR(100),
    bank_reference VARCHAR(100) UNIQUE,
    deposit_date DATE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_VERIFICATION',
    reversed_payment_id BIGINT NULL REFERENCES payments(id) ON DELETE RESTRICT,
    exchange_rate_snapshot NUMERIC(14, 4) NULL,
    notes TEXT,
    captured_by BIGINT NOT NULL REFERENCES users(id),
    verified_by BIGINT NULL REFERENCES users(id),
    verified_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_payments_currency CHECK (currency IN ('USD', 'ZiG')),
    CONSTRAINT chk_payments_status CHECK (status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'REVERSED')),
    CONSTRAINT chk_payments_method CHECK (payment_method IN ('BANK_DEPOSIT', 'ZIPIT', 'ECOCASH', 'POS_SWIPE', 'REVERSAL')),
    -- Deposits are strictly positive; reversals are strictly negative and must point at the original
    CONSTRAINT chk_payments_amount_sign CHECK (
        (payment_method = 'REVERSAL' AND amount < 0 AND reversed_payment_id IS NOT NULL)
        OR (payment_method <> 'REVERSAL' AND amount > 0 AND reversed_payment_id IS NULL)
    ),
    CONSTRAINT chk_payments_exchange_rate CHECK (exchange_rate_snapshot IS NULL OR exchange_rate_snapshot > 0),
    CONSTRAINT chk_payments_verification CHECK (
        (status IN ('VERIFIED', 'REVERSED') AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
        OR status IN ('PENDING_VERIFICATION', 'REJECTED')
    )
);

-- A payment can only ever be reversed once
CREATE UNIQUE INDEX uq_payments_reversed_payment_id
    ON payments (reversed_payment_id)
    WHERE reversed_payment_id IS NOT NULL;
CREATE INDEX idx_payments_enrollment_currency ON payments (enrollment_id, currency);
CREATE INDEX idx_payments_invoice_id ON payments (invoice_id);
CREATE INDEX idx_payments_status ON payments (status);
CREATE INDEX idx_payments_verified_at ON payments (verified_at);
CREATE INDEX idx_payments_created_at ON payments (created_at);

-- ---------------------------------------------------------------------------
-- Receipts: one sequential receipt per verified deposit
-- ---------------------------------------------------------------------------
CREATE TABLE receipts (
    id BIGSERIAL PRIMARY KEY,
    receipt_number VARCHAR(50) NOT NULL UNIQUE,
    payment_id BIGINT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
    issued_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    issued_by BIGINT NOT NULL REFERENCES users(id)
);

CREATE INDEX idx_receipts_issued_at ON receipts (issued_at);
