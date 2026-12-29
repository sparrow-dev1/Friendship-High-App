-- V14: Support ACCOUNTANT role display/alias alongside legacy BURSAR records

INSERT INTO roles (name, description)
VALUES ('ACCOUNTANT', 'School Accountant managing USD/ZiG fee collections, receipts, and POPs')
ON CONFLICT (name) DO NOTHING;
