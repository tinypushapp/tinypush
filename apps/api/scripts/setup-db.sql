-- Run once: sudo -u postgres psql -f scripts/setup-db.sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tinypush') THEN
    CREATE ROLE tinypush LOGIN PASSWORD 'tinypush' CREATEDB;
  END IF;
END $$;
SELECT 'CREATE DATABASE tinypush_dev OWNER tinypush' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'tinypush_dev')\gexec
SELECT 'CREATE DATABASE tinypush_test OWNER tinypush' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'tinypush_test')\gexec
