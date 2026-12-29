-- V11: Seed Friendship High School Master Timetable (9-period Zimbabwean secondary schedule)
-- Note: Uses V11 because V9 (deputy head folders) and V10 (exercise targets & timetable_slots) are already applied.

-- 1. Extend timetable_slots for parallel/option subjects (e.g. ECON/HIST, FRS/MATHS) and bell times
ALTER TABLE timetable_slots
    ADD COLUMN IF NOT EXISTS secondary_subject_id BIGINT REFERENCES subjects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS display_code VARCHAR(30),
    ADD COLUMN IF NOT EXISTS start_time VARCHAR(10),
    ADD COLUMN IF NOT EXISTS end_time VARCHAR(10);

-- Enforce zero teacher double-booking in the same term + day + period across different classes
CREATE UNIQUE INDEX IF NOT EXISTS uq_timetable_slots_no_teacher_clash
    ON timetable_slots (term_id, teacher_id, day_of_week, period_number)
    WHERE teacher_id IS NOT NULL;

-- 2. Ensure all 13 FHS subject codes exist
INSERT INTO subjects (code, name, department, is_active)
VALUES
    ('MATHS', 'Mathematics', 'Sciences', TRUE),
    ('ENG', 'English Language', 'Languages', TRUE),
    ('SHONA', 'Shona', 'Languages', TRUE),
    ('SCIE', 'Combined Science', 'Sciences', TRUE),
    ('GEO', 'Geography', 'Humanities', TRUE),
    ('ACC', 'Accounting', 'Commercials', TRUE),
    ('BES', 'Business Enterprise Skills', 'Commercials', TRUE),
    ('HER', 'Heritage Studies', 'Humanities', TRUE),
    ('SOC', 'Sociology', 'Humanities', TRUE),
    ('STATS', 'Statistics', 'Sciences', TRUE),
    ('ECON', 'Economics', 'Commercials', TRUE),
    ('HIST', 'History', 'Humanities', TRUE),
    ('FRS', 'Family & Religious Studies', 'Humanities', TRUE)
ON CONFLICT DO NOTHING;

-- 3. Ensure the 7 classes exist
INSERT INTO classes (form_level, stream_name, display_name, capacity, is_active)
VALUES
    (1, 'A', 'Form 1A', 40, TRUE),
    (1, 'B', 'Form 1B', 40, TRUE),
    (2, 'A', 'Form 2A', 40, TRUE),
    (3, 'A', 'Form 3A', 40, TRUE),
    (4, 'A', 'Form 4A', 40, TRUE),
    (5, 'Commercials', 'Lower 6 Commercials', 35, TRUE),
    (5, 'Sciences', 'Lower 6 Sciences', 35, TRUE)
ON CONFLICT (display_name) DO NOTHING;

-- 4. Seed full MON-FRI, P1-P9 Master Timetable for all 7 classes with zero teacher clashes
DO $$
DECLARE
    v_term_id BIGINT;
    v_days TEXT[] := ARRAY['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
    v_start_times TEXT[] := ARRAY['07:15', '07:45', '08:20', '08:55', '09:30', '10:40', '11:10', '11:45', '12:20'];
    v_end_times TEXT[] := ARRAY['07:45', '08:20', '08:55', '09:30', '10:05', '11:10', '11:45', '12:20', '12:55'];
    v_classes TEXT[] := ARRAY[
        'Form 1A',
        'Form 1B',
        'Form 2A',
        'Form 3A',
        'Form 4A',
        'Lower 6 Commercials',
        'Lower 6 Sciences'
    ];
    v_rooms TEXT[] := ARRAY['Rm 1A', 'Rm 1B', 'Rm 2A', 'Rm 3A', 'Rm 4A', 'L6 Com', 'Sci Lab'];

    -- 5 days x 9 periods = 45 slots per class (indexed 1..45: (day_idx-1)*9 + period)
    v_f1a TEXT[] := ARRAY[
        'MATHS','MATHS','ENG','SHONA','SCIE','GEO','ACC','BES','HER',
        'ENG','SCIE','MATHS','GEO','SHONA','HIST','FRS','ACC','BES',
        'SCIE','SCIE','MATHS','ENG','HER','SHONA','GEO','HIST','FRS',
        'SHONA','ENG','SCIE','MATHS','ACC','BES','HER','GEO','HIST',
        'MATHS','ENG','SHONA','SCIE','FRS','ACC','BES','HER','GEO'
    ];
    v_f1b TEXT[] := ARRAY[
        'ENG','SHONA','SCIE','MATHS','GEO','ACC','BES','HER','HIST',
        'MATHS','MATHS','ENG','SCIE','FRS','GEO','SHONA','HER','ACC',
        'GEO','HIST','SHONA','SCIE','MATHS','ENG','BES','ACC','FRS',
        'SCIE','SCIE','MATHS','ENG','SHONA','GEO','HIST','FRS','HER',
        'ACC','BES','MATHS','ENG','SCIE','SHONA','GEO','HER','HIST'
    ];
    v_f2a TEXT[] := ARRAY[
        'SCIE','MATHS','GEO','ENG','SHONA','HIST','FRS','ACC','BES',
        'SHONA','ENG','SCIE','MATHS','ACC','BES','HER','GEO','HIST',
        'MATHS','MATHS','ENG','SHONA','SCIE','GEO','ACC','BES','HER',
        'GEO','HIST','FRS','SCIE','MATHS','ENG','SHONA','ACC','BES',
        'ENG','SCIE','MATHS','HER','SHONA','GEO','HIST','FRS','ACC'
    ];
    v_f3a TEXT[] := ARRAY[
        'ACC','BES','MATHS','SCIE','ENG','SHONA','GEO','ECON','HIST',
        'GEO','ECON','SHONA','ENG','MATHS','SCIE','ACC','BES','SOC',
        'ENG','ENG','MATHS','SCIE','ECON','ACC','GEO','HIST','FRS',
        'MATHS','SCIE','ACC','BES','SHONA','ENG','SOC','HER','GEO',
        'SCIE','MATHS','ENG','SHONA','BES','ECON','HIST','FRS','SOC'
    ];
    v_f4a TEXT[] := ARRAY[
        'ENG','GEO','ACC','BES','MATHS','SCIE','SHONA','SOC','FRS',
        'SCIE','SCIE','MATHS','ENG','ECON','HIST','GEO','ACC','BES',
        'SHONA','ECON','SCIE','MATHS','ENG','SOC','HIST','FRS','ACC',
        'ACC','BES','ENG','SHONA','GEO','MATHS','SCIE','ECON','HER',
        'MATHS','MATHS','SCIE','ENG','SHONA','GEO','ACC','BES','SOC'
    ];
    v_l6c TEXT[] := ARRAY[
        'ACC','ACC','BES','ECON/HIST','ECON/HIST','STATS','FRS/MATHS','ECON','BES',
        'BES','BES','ACC','STATS','STATS','ECON/HIST','ACC','FRS/MATHS','ECON',
        'ECON/HIST','ECON/HIST','STATS','ACC','ACC','BES','ECON','FRS/MATHS','STATS',
        'STATS','FRS/MATHS','ECON','BES','BES','ACC','ECON/HIST','ACC','BES',
        'ACC','ECON','BES','FRS/MATHS','FRS/MATHS','STATS','ECON/HIST','BES','ACC'
    ];
    v_l6s TEXT[] := ARRAY[
        'MATHS','MATHS','SCIE','SCIE','STATS','GEO','ECON/HIST','FRS/MATHS','STATS',
        'SCIE','STATS','MATHS','FRS/MATHS','GEO','SCIE','MATHS','STATS','ECON/HIST',
        'STATS','GEO','SCIE','MATHS','MATHS','FRS/MATHS','SCIE','GEO','ECON/HIST',
        'FRS/MATHS','SCIE','STATS','MATHS','SCIE','GEO','STATS','MATHS','SCIE',
        'GEO','MATHS','SCIE','STATS','ECON/HIST','MATHS','FRS/MATHS','SCIE','STATS'
    ];

    v_day_idx INT;
    v_period INT;
    v_cls_idx INT;
    v_slot_idx INT;
    v_class_id BIGINT;
    v_code_raw TEXT;
    v_primary_code TEXT;
    v_secondary_code TEXT;
    v_primary_subj_id BIGINT;
    v_secondary_subj_id BIGINT;
    v_primary_dept TEXT;
    v_teacher_id BIGINT;
    v_used_teachers BIGINT[];
BEGIN
    SELECT id INTO v_term_id
    FROM terms
    WHERE is_current = TRUE
    ORDER BY start_date DESC
    LIMIT 1;

    IF v_term_id IS NULL THEN
        SELECT id INTO v_term_id FROM terms ORDER BY start_date DESC LIMIT 1;
    END IF;

    IF v_term_id IS NULL THEN
        RETURN;
    END IF;

    FOR v_day_idx IN 1..5 LOOP
        FOR v_period IN 1..9 LOOP
            v_used_teachers := ARRAY[]::BIGINT[];

            -- Preserve any teacher already assigned in this term/day/period
            SELECT COALESCE(array_agg(teacher_id), ARRAY[]::BIGINT[])
            INTO v_used_teachers
            FROM timetable_slots
            WHERE term_id = v_term_id
              AND day_of_week = v_days[v_day_idx]
              AND period_number = v_period
              AND teacher_id IS NOT NULL;

            FOR v_cls_idx IN 1..7 LOOP
                SELECT id INTO v_class_id
                FROM classes
                WHERE display_name = v_classes[v_cls_idx]
                LIMIT 1;

                IF v_class_id IS NULL THEN
                    CONTINUE;
                END IF;

                -- Skip if slot already exists for this class/day/period
                IF EXISTS (
                    SELECT 1 FROM timetable_slots
                    WHERE term_id = v_term_id
                      AND class_id = v_class_id
                      AND day_of_week = v_days[v_day_idx]
                      AND period_number = v_period
                ) THEN
                    CONTINUE;
                END IF;

                v_slot_idx := (v_day_idx - 1) * 9 + v_period;
                v_code_raw := CASE v_cls_idx
                    WHEN 1 THEN v_f1a[v_slot_idx]
                    WHEN 2 THEN v_f1b[v_slot_idx]
                    WHEN 3 THEN v_f2a[v_slot_idx]
                    WHEN 4 THEN v_f3a[v_slot_idx]
                    WHEN 5 THEN v_f4a[v_slot_idx]
                    WHEN 6 THEN v_l6c[v_slot_idx]
                    ELSE v_l6s[v_slot_idx]
                END;

                IF position('/' IN v_code_raw) > 0 THEN
                    v_primary_code := split_part(v_code_raw, '/', 1);
                    v_secondary_code := split_part(v_code_raw, '/', 2);
                ELSE
                    v_primary_code := v_code_raw;
                    v_secondary_code := NULL;
                END IF;

                -- Resolve primary subject (match code or canonical name)
                SELECT id, department INTO v_primary_subj_id, v_primary_dept
                FROM subjects
                WHERE upper(code) = v_primary_code
                   OR (v_primary_code = 'MATHS' AND lower(name) LIKE 'math%')
                   OR (v_primary_code = 'ENG' AND lower(name) LIKE 'english%')
                   OR (v_primary_code = 'SHONA' AND lower(name) LIKE '%shona%')
                   OR (v_primary_code = 'SCIE' AND lower(name) LIKE '%science%')
                   OR (v_primary_code = 'GEO' AND lower(name) LIKE 'geography%')
                   OR (v_primary_code = 'ACC' AND lower(name) LIKE 'account%')
                   OR (v_primary_code = 'BES' AND lower(name) LIKE 'business%')
                   OR (v_primary_code = 'HER' AND lower(name) LIKE 'heritage%')
                   OR (v_primary_code = 'SOC' AND lower(name) LIKE 'sociology%')
                   OR (v_primary_code = 'STATS' AND lower(name) LIKE 'stat%')
                   OR (v_primary_code = 'ECON' AND lower(name) LIKE 'econ%')
                   OR (v_primary_code = 'HIST' AND lower(name) LIKE 'hist%')
                   OR (v_primary_code = 'FRS' AND (lower(name) LIKE '%religious%' OR lower(name) LIKE 'family%'))
                ORDER BY CASE WHEN upper(code) = v_primary_code THEN 0 ELSE 1 END, id ASC
                LIMIT 1;

                IF v_primary_subj_id IS NULL THEN
                    CONTINUE;
                END IF;

                v_secondary_subj_id := NULL;
                IF v_secondary_code IS NOT NULL THEN
                    SELECT id INTO v_secondary_subj_id
                    FROM subjects
                    WHERE upper(code) = v_secondary_code
                       OR (v_secondary_code = 'MATHS' AND lower(name) LIKE 'math%')
                       OR (v_secondary_code = 'HIST' AND lower(name) LIKE 'hist%')
                       OR (v_secondary_code = 'FRS' AND (lower(name) LIKE '%religious%' OR lower(name) LIKE 'family%'))
                       OR (v_secondary_code = 'ECON' AND lower(name) LIKE 'econ%')
                    ORDER BY CASE WHEN upper(code) = v_secondary_code THEN 0 ELSE 1 END, id ASC
                    LIMIT 1;
                END IF;

                -- Pick an available active teacher NOT already booked in this (day, period)
                SELECT tp.user_id INTO v_teacher_id
                FROM teacher_profiles tp
                JOIN users u ON u.id = tp.user_id
                WHERE tp.is_active = TRUE
                  AND u.is_active = TRUE
                  AND NOT (tp.user_id = ANY(v_used_teachers))
                ORDER BY
                    CASE WHEN v_primary_dept IS NOT NULL AND lower(COALESCE(tp.department, '')) = lower(v_primary_dept) THEN 0 ELSE 1 END,
                    ((tp.user_id + v_day_idx * 7 + v_period * 3 + v_cls_idx) % 97),
                    tp.user_id
                LIMIT 1;

                IF v_teacher_id IS NOT NULL THEN
                    v_used_teachers := array_append(v_used_teachers, v_teacher_id);
                END IF;

                INSERT INTO timetable_slots (
                    term_id,
                    class_id,
                    subject_id,
                    secondary_subject_id,
                    teacher_id,
                    day_of_week,
                    period_number,
                    display_code,
                    start_time,
                    end_time,
                    room
                )
                VALUES (
                    v_term_id,
                    v_class_id,
                    v_primary_subj_id,
                    v_secondary_subj_id,
                    v_teacher_id,
                    v_days[v_day_idx],
                    v_period,
                    v_code_raw,
                    v_start_times[v_period],
                    v_end_times[v_period],
                    v_rooms[v_cls_idx]
                )
                ON CONFLICT (term_id, class_id, day_of_week, period_number) DO NOTHING;
            END LOOP;
        END LOOP;
    END LOOP;
END $$;
