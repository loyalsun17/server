-- Run against your local PostgreSQL server (database must exist).
-- Example: psql -U postgres -d botserver -f sql/schema.sql

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('super_admin', 'admin', 'user');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role user_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION users_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_updated_at ON users;
CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE PROCEDURE users_set_updated_at();

CREATE TABLE IF NOT EXISTS bot_tokens (
  id SERIAL PRIMARY KEY,
  bot_name VARCHAR(255) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  token_hint VARCHAR(32) NOT NULL,
  bot_code TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS bot_tokens_updated_at ON bot_tokens;
CREATE TRIGGER bot_tokens_updated_at
  BEFORE UPDATE ON bot_tokens
  FOR EACH ROW
  EXECUTE PROCEDURE users_set_updated_at();

CREATE TABLE IF NOT EXISTS bot_code_template (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  template TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_bot_access (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bot_token_id INT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, bot_token_id)
);

CREATE INDEX IF NOT EXISTS admin_bot_access_bot_token_id_idx
  ON admin_bot_access (bot_token_id);

CREATE TABLE IF NOT EXISTS system_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_injection_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auto_injection_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by INT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS bot_targets (
  id SERIAL PRIMARY KEY,
  bot_token_id INT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
  target_key VARCHAR(255) NOT NULL,
  display_name VARCHAR(255),
  os_type VARCHAR(32),
  hostname VARCHAR(255),
  username VARCHAR(255),
  ip_address VARCHAR(45),
  location VARCHAR(255),
  country_code CHAR(2),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bot_token_id, target_key)
);

CREATE INDEX IF NOT EXISTS bot_targets_last_seen_at_idx ON bot_targets (last_seen_at DESC);
CREATE INDEX IF NOT EXISTS bot_targets_bot_token_id_idx ON bot_targets (bot_token_id);
