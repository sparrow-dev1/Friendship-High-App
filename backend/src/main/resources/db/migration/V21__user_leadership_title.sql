-- V21: Add nullable leadership_title (SENIOR_MASTER / SENIOR_WOMAN) on users

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS leadership_title VARCHAR(30);

UPDATE users u
SET leadership_title = 'SENIOR_MASTER'
WHERE u.leadership_title IS NULL
  AND EXISTS (
      SELECT 1
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = u.id
        AND r.name = 'SENIOR_MASTER'
  );

UPDATE users u
SET leadership_title = 'SENIOR_WOMAN'
WHERE u.leadership_title IS NULL
  AND EXISTS (
      SELECT 1
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = u.id
        AND r.name = 'SENIOR_WOMAN'
  );

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS chk_users_leadership_title,
    ADD CONSTRAINT chk_users_leadership_title
        CHECK (leadership_title IS NULL OR leadership_title IN ('SENIOR_MASTER', 'SENIOR_WOMAN'));
