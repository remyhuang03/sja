CREATE TABLE showcase_pages (
 id UUID PRIMARY KEY,
 account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 title VARCHAR(120) NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 project_url TEXT NOT NULL DEFAULT '',
 published BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX showcase_pages_by_account ON showcase_pages (account_id, updated_at DESC, id);

CREATE TABLE showcase_versions (
 id UUID PRIMARY KEY,
 sequence BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
 showcase_id UUID NOT NULL REFERENCES showcase_pages(id) ON DELETE CASCADE,
 version VARCHAR(40) NOT NULL,
 notes VARCHAR(1000) NOT NULL DEFAULT '',
 report JSONB,
 settings JSONB,
 request_digest BYTEA NOT NULL CHECK (octet_length(request_digest) = 32),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (showcase_id, version)
);
CREATE INDEX showcase_versions_recent ON showcase_versions (showcase_id, sequence DESC);
