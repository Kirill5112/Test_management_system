-- =========================================================
-- TMS / test_repository schema, V3
-- Волна 5: seed-администратор для логина до появления первой регистрации.
-- Пароль: admin123 (BCrypt, проверен при генерации).
-- =========================================================

INSERT INTO users (id, username, email, password_hash, first_name, last_name, role, active)
VALUES ('00000000-0000-0000-0000-0000000000ad',
        'admin', 'admin@tms.local',
        '$2a$10$9IUYrXziEUk.q6XbbxB4nOSs4C7IIgtVbcxakZrn.rbhdcjMyubf2',
        'System', 'Administrator', 'ADMIN', TRUE)
ON CONFLICT DO NOTHING;
