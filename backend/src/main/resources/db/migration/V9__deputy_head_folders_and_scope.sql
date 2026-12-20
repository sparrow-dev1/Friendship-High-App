-- V9: Role-Scoped Folders for Deputy Head (isolated from Head's private executive folders)

ALTER TABLE head_folders
    ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'HEAD',
    ADD COLUMN IF NOT EXISTS read_only BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE head_folders
    DROP CONSTRAINT IF EXISTS chk_head_folders_scope,
    ADD CONSTRAINT chk_head_folders_scope CHECK (scope IN ('HEAD', 'DEPUTY'));

CREATE INDEX IF NOT EXISTS idx_head_folders_scope ON head_folders (scope);

-- Seed Deputy Head operational folders + read-only "From the Head" directives folder
INSERT INTO head_folders (name, description, scope, read_only, created_by)
SELECT v.name, v.description, 'DEPUTY', v.read_only, u.id
FROM (VALUES
    ('Timetables',       'Master class and teacher timetables',                              FALSE),
    ('Exam Schedules',   'Internal tests and ZIMSEC examination timetables',                 FALSE),
    ('Relief Rosters',   'Daily relief cover allocations for absent staff',                  FALSE),
    ('Academic Reports', 'Termly marks progress and academic analysis reports',              FALSE),
    ('Department Memos', 'Notices and memos to HODs and subject teachers',                   FALSE),
    ('From the Head',    'Read-only directives and circulars sent by the School Head',       TRUE)
) AS v(name, description, read_only)
LEFT JOIN (SELECT id FROM users ORDER BY id ASC LIMIT 1) u ON TRUE
ON CONFLICT (name) DO NOTHING;
