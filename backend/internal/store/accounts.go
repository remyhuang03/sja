package store

import (
	"context"
	"crypto/hmac"
	"errors"

	"github.com/jackc/pgx/v5"
)

type Account struct {
	ID    int64
	Email string
}

func (s *Store) AuthRate(ctx context.Context, key string, limit int) (bool, error) {
	return authRate(ctx, s.Pool, key, limit)
}

type authQuery interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func authRate(ctx context.Context, db authQuery, key string, limit int) (bool, error) {
	var allowed bool
	err := db.QueryRow(ctx, `
		INSERT INTO auth_rate_limits(scope, expires_at, requests)
		VALUES($1, now() + interval '1 hour', 1)
		ON CONFLICT (scope) DO UPDATE SET
			requests = CASE WHEN auth_rate_limits.expires_at <= now() THEN 1 ELSE auth_rate_limits.requests + 1 END,
			expires_at = CASE WHEN auth_rate_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END
		WHERE auth_rate_limits.expires_at <= now() OR auth_rate_limits.requests < $2
		RETURNING true`, key, limit).Scan(&allowed)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return allowed, err
}

func (s *Store) IssueLoginCode(ctx context.Context, email, emailRateKey string, digest []byte) (bool, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		INSERT INTO login_challenges(email, digest, issued_at, expires_at)
		VALUES($1, $2, now(), now() + interval '10 minutes')
		ON CONFLICT (email) DO UPDATE SET
			digest=EXCLUDED.digest, issued_at=EXCLUDED.issued_at, expires_at=EXCLUDED.expires_at, attempts=0
		WHERE login_challenges.issued_at <= now() - interval '1 minute'`, email, digest)
	if err != nil || tag.RowsAffected() == 0 {
		return false, err
	}
	for _, rate := range []struct {
		key string
		max int
	}{{emailRateKey, 5}, {"code-delivery", 300}} {
		allowed, err := authRate(ctx, tx, rate.key, rate.max)
		if err != nil || !allowed {
			return false, err
		}
	}
	return true, tx.Commit(ctx)
}

// CompleteLogin consumes a valid code and creates its session in one transaction.
func (s *Store) CompleteLogin(ctx context.Context, email string, codeDigest, sessionDigest []byte) (bool, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)

	var actual []byte
	var attempts int
	err = tx.QueryRow(ctx, `SELECT digest, attempts FROM login_challenges
		WHERE email=$1 AND expires_at>now() FOR UPDATE`, email).Scan(&actual, &attempts)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && attempts >= 5) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !hmac.Equal(actual, codeDigest) {
		if _, err := tx.Exec(ctx, "UPDATE login_challenges SET attempts=attempts+1 WHERE email=$1", email); err != nil {
			return false, err
		}
		return false, tx.Commit(ctx)
	}

	var id int64
	if err := tx.QueryRow(ctx, `
		INSERT INTO accounts(email) VALUES($1) ON CONFLICT (email) DO UPDATE SET email=EXCLUDED.email
		RETURNING id`, email).Scan(&id); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO account_sessions(digest, account_id, expires_at)
		VALUES($1, $2, now()+interval '30 days')`, sessionDigest, id); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, "UPDATE login_challenges SET attempts=5 WHERE email=$1", email); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

func (s *Store) AccountForSession(ctx context.Context, digest []byte) (Account, error) {
	var account Account
	err := s.Pool.QueryRow(ctx, `
		SELECT a.id, a.email FROM account_sessions s JOIN accounts a ON a.id=s.account_id
		WHERE s.digest=$1 AND s.expires_at>now()`, digest).Scan(&account.ID, &account.Email)
	return account, err
}

func (s *Store) DeleteSession(ctx context.Context, digest []byte) error {
	_, err := s.Pool.Exec(ctx, "DELETE FROM account_sessions WHERE digest=$1", digest)
	return err
}

func (s *Store) CleanupAccountData(ctx context.Context) error {
	_, err := s.Pool.Exec(ctx, `
		DELETE FROM login_challenges WHERE expires_at<=now();
		DELETE FROM auth_rate_limits WHERE expires_at<=now();
		DELETE FROM account_sessions WHERE expires_at<=now();
		DELETE FROM analysis_save_receipts WHERE expires_at<=now()`)
	return err
}
