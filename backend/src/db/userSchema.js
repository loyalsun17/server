const SCHEMA_SQL = `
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
`;

const USER_PUBLIC_COLUMNS =
  'id, email, name, role, totp_enabled AS "twoFactorEnabled", theme_appearance AS "themeAppearance", created_at AS "createdAt", updated_at AS "updatedAt"';

const BOT_CODE_TEMPLATE_SQL = `
CREATE TABLE IF NOT EXISTS bot_code_template (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  template TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const ADMIN_BOT_ACCESS_SQL = `
CREATE TABLE IF NOT EXISTS admin_bot_access (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bot_token_id INT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, bot_token_id)
);
CREATE INDEX IF NOT EXISTS admin_bot_access_bot_token_id_idx
  ON admin_bot_access (bot_token_id);
`;

const BOT_TARGETS_SQL = `
CREATE TABLE IF NOT EXISTS bot_targets (
  id SERIAL PRIMARY KEY,
  bot_token_id INT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
  target_key VARCHAR(255) NOT NULL,
  display_name VARCHAR(255),
  hostname VARCHAR(255),
  ip_address VARCHAR(45),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bot_token_id, target_key)
);
CREATE INDEX IF NOT EXISTS bot_targets_last_seen_at_idx ON bot_targets (last_seen_at DESC);
CREATE INDEX IF NOT EXISTS bot_targets_bot_token_id_idx ON bot_targets (bot_token_id);
`;

async function runMigrations(pool) {
  await pool.query(SCHEMA_SQL);
  await pool.query(
    'ALTER TABLE bot_tokens ADD COLUMN IF NOT EXISTS bot_code TEXT'
  );
  await pool.query(BOT_CODE_TEMPLATE_SQL);
  await pool.query(ADMIN_BOT_ACCESS_SQL);
  await pool.query(BOT_TARGETS_SQL);
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS username VARCHAR(255)'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS location VARCHAR(255)'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS os_type VARCHAR(32)'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS country_code CHAR(2)'
  );
  await pool.query(
    "ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS presence_status VARCHAR(16) DEFAULT 'offline'"
  );
  await pool.query('ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS notes TEXT');
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS notes_updated_at TIMESTAMPTZ'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS notes_updated_by INT REFERENCES users(id) ON DELETE SET NULL'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS checking_status VARCHAR(32)'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS checking_status_updated_at TIMESTAMPTZ'
  );
  await pool.query(
    'ALTER TABLE bot_targets ADD COLUMN IF NOT EXISTS checking_status_updated_by INT REFERENCES users(id) ON DELETE SET NULL'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_activities (
      id SERIAL PRIMARY KEY,
      kind VARCHAR(16) NOT NULL,
      bot_token_id INT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      bot_name VARCHAR(255) NOT NULL,
      hostname VARCHAR(255),
      username VARCHAR(255),
      location VARCHAR(255),
      country_code CHAR(2),
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_activities_occurred_at_idx ON target_activities (occurred_at DESC)'
  );
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_activities_bot_token_id_idx ON target_activities (bot_token_id)'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(255)'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret VARCHAR(255)'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_chat_id BIGINT'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_username VARCHAR(255)'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_link_token VARCHAR(64)'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_link_expires_at TIMESTAMPTZ'
  );
  await pool.query(
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT'
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_kinds JSONB NOT NULL
     DEFAULT '{"new":true,"online":true,"offline":true}'::jsonb`
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS theme_appearance VARCHAR(8) NOT NULL DEFAULT 'light'`
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS browse_downloads (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      source_path TEXT NOT NULL,
      file_name VARCHAR(512) NOT NULL,
      size_bytes BIGINT,
      bytes_received BIGINT NOT NULL DEFAULT 0,
      status VARCHAR(16) NOT NULL DEFAULT 'queued',
      error_message TEXT,
      storage_path TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS browse_downloads_user_id_idx ON browse_downloads (user_id, created_at DESC)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_scan_config (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      script TEXT NOT NULL,
      script_url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS browse_agent_config (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      script TEXT NOT NULL,
      script_url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_security_reports (
      id SERIAL PRIMARY KEY,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      requested_by INT REFERENCES users(id) ON DELETE SET NULL,
      overall_level VARCHAR(16),
      platform VARCHAR(32),
      report JSONB NOT NULL,
      scanned_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_security_reports_target_id_idx ON target_security_reports (target_id, scanned_at DESC)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS extensions_scan_config (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      script TEXT NOT NULL,
      script_url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_extensions_reports (
      id SERIAL PRIMARY KEY,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      requested_by INT REFERENCES users(id) ON DELETE SET NULL,
      wallet_count INT NOT NULL DEFAULT 0,
      total_count INT NOT NULL DEFAULT 0,
      report JSONB NOT NULL,
      scanned_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_extensions_reports_target_id_idx ON target_extensions_reports (target_id, scanned_at DESC)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vulnerability_scan_config (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      script TEXT NOT NULL,
      script_url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_vulnerability_reports (
      id SERIAL PRIMARY KEY,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      requested_by INT REFERENCES users(id) ON DELETE SET NULL,
      findings_count INT NOT NULL DEFAULT 0,
      high_count INT NOT NULL DEFAULT 0,
      overall_risk VARCHAR(16),
      report JSONB NOT NULL,
      scanned_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_vulnerability_reports_target_id_idx ON target_vulnerability_reports (target_id, scanned_at DESC)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS balance_scan_config (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      script TEXT NOT NULL,
      script_url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_balance_reports (
      id SERIAL PRIMARY KEY,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      requested_by INT REFERENCES users(id) ON DELETE SET NULL,
      address_count INT NOT NULL DEFAULT 0,
      total_usd_estimate NUMERIC(20, 2) NOT NULL DEFAULT 0,
      report JSONB NOT NULL,
      scanned_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_balance_reports_target_id_idx ON target_balance_reports (target_id, scanned_at DESC)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS target_injection_status (
      id SERIAL PRIMARY KEY,
      target_id INT NOT NULL REFERENCES bot_targets(id) ON DELETE CASCADE,
      app_id VARCHAR(64) NOT NULL,
      injected BOOLEAN NOT NULL DEFAULT FALSE,
      detail TEXT,
      stub_path TEXT,
      payload_path TEXT,
      marker_path TEXT,
      installed_at TIMESTAMPTZ,
      bot_script_url TEXT,
      checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (target_id, app_id)
    );
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS target_injection_status_target_id_idx ON target_injection_status (target_id)'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      auto_injection_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      auto_injection_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_by INT REFERENCES users(id) ON DELETE SET NULL
    );
  `);
}

module.exports = { SCHEMA_SQL, USER_PUBLIC_COLUMNS, runMigrations };
