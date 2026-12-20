-- V7: Headmaster Digital Filing Cabinet (Folders & Documents) + Leadership/Front-Desk Roles

-- Ensure ACCOUNTS_CLERK and RECEPTIONIST roles exist for role assignment
INSERT INTO roles (name, description) VALUES
    ('ACCOUNTS_CLERK', 'School fees deposit capture and receipting'),
    ('RECEPTIONIST', 'Front desk enrolment intake and general enquiries')
ON CONFLICT (name) DO NOTHING;

-- Headmaster folders (e.g. Staff, Official Letters, Ministry Circulars)
CREATE TABLE head_folders (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    description VARCHAR(500),
    created_by BIGINT REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Documents stored inside Headmaster folders (PDF, DOCX, or scanned images)
CREATE TABLE head_documents (
    id BIGSERIAL PRIMARY KEY,
    folder_id BIGINT NOT NULL REFERENCES head_folders(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(150) NOT NULL,
    file_size BIGINT NOT NULL,
    file_data BYTEA NOT NULL,
    uploaded_by BIGINT REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_head_documents_folder ON head_documents (folder_id);
CREATE INDEX idx_head_documents_created_at ON head_documents (created_at DESC);

-- Seed starter folders for the Headmaster's filing cabinet
INSERT INTO head_folders (name, description, created_by)
SELECT v.name, v.description, u.id
FROM (VALUES
    ('Staff', 'Staff appointments, memos, and HR correspondence'),
    ('Official Letters', 'Drafted and signed school letters and notices'),
    ('Ministry Circulars', 'Ministry of Primary and Secondary Education circulars')
) AS v(name, description)
LEFT JOIN (SELECT id FROM users ORDER BY id ASC LIMIT 1) u ON TRUE
ON CONFLICT (name) DO NOTHING;
