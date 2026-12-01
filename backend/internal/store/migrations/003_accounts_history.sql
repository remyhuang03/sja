CREATE TABLE accounts (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email VARCHAR(254) NOT NULL UNIQUE
);

CREATE TABLE login_challenges (
 email VARCHAR(254) PRIMARY KEY,
 digest BYTEA NOT NULL CHECK (octet_length(digest) = 32),
 issued_at TIMESTAMPTZ NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 attempts SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX login_challenges_expiry ON login_challenges (expires_at);

CREATE TABLE auth_rate_limits (
 scope TEXT PRIMARY KEY,
 expires_at TIMESTAMPTZ NOT NULL,
 requests INTEGER NOT NULL
);
CREATE INDEX auth_rate_limits_expiry ON auth_rate_limits (expires_at);

CREATE TABLE account_sessions (
 digest BYTEA PRIMARY KEY CHECK (octet_length(digest) = 32),
 account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX account_sessions_expiry ON account_sessions (expires_at);

CREATE TABLE analysis_save_receipts (
 digest BYTEA PRIMARY KEY CHECK (octet_length(digest) = 32),
 browser_digest BYTEA NOT NULL CHECK (octet_length(browser_digest) = 32),
 account_id BIGINT REFERENCES accounts(id) ON DELETE CASCADE,
 report_stamp TEXT NOT NULL UNIQUE,
 report JSONB NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX analysis_save_receipts_expiry ON analysis_save_receipts (expires_at);

CREATE TABLE account_history (
 id UUID PRIMARY KEY,
 account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 report_stamp TEXT NOT NULL,
 title VARCHAR(160) NOT NULL,
 report JSONB NOT NULL,
 settings JSONB CHECK (settings IS NULL OR jsonb_typeof(settings) = 'object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (account_id, report_stamp)
);
CREATE INDEX account_history_recent ON account_history (account_id, created_at DESC, id DESC);
