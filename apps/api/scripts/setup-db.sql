-- Run once: sudo -u postgres psql -f scripts/setup-db.sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'notif') THEN
    CREATE ROLE notif LOGIN PASSWORD 'notif' CREATEDB;
  END IF;
END $$;
SELECT 'CREATE DATABASE notif_dev OWNER notif' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'notif_dev')\gexec
SELECT 'CREATE DATABASE notif_test OWNER notif' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'notif_test')\gexec
