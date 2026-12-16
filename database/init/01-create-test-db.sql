-- Runs only the first time the Postgres volume is created.
-- A separate database for automated tests, so demo data is never wiped by tests.
CREATE DATABASE helpdesk_test OWNER helpdesk;
