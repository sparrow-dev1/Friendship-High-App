-- V2: Seed initial Headmaster/Admin account and assign HEAD role

INSERT INTO users (username, email, password_hash, full_name, is_active)
VALUES (
    'admin',
    'admin@friendshiphigh.ac.zw',
    '$2a$12$Ar.8aNjftda7htjklno3p.ZKOo1835chRJ21xGOvO1eo1js9vzxP6',
    'System Administrator',
    TRUE
)
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'HEAD'
WHERE u.username = 'admin'
ON CONFLICT (user_id, role_id) DO NOTHING;
