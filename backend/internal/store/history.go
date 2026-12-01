package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/remyhuang03/sja/backend/internal/analyzer"
)

type HistoryItem struct {
	ID        string                `json:"id"`
	Title     string                `json:"title"`
	Stamp     string                `json:"-"`
	Report    analyzer.Report       `json:"report"`
	Settings  *HistoryImageSettings `json:"settings,omitempty"`
	CreatedAt time.Time             `json:"created_at"`
}

type HistoryImageSettings struct {
	Mode    string  `json:"mode"`
	Order   string  `json:"order"`
	Theme   string  `json:"theme"`
	Details *string `json:"details,omitempty"`
}

type HistoryCursor struct {
	CreatedAt time.Time
	ID        string
}

func (s *Store) AddAnalysisReceipt(ctx context.Context, digest, browserDigest []byte, accountID *int64, stamp string, report analyzer.Report) error {
	_, err := s.Pool.Exec(ctx, `
		INSERT INTO analysis_save_receipts(digest, browser_digest, account_id, report_stamp, report, expires_at)
		VALUES($1, $2, $3, $4, $5, now()+interval '30 days')`, digest, browserDigest, accountID, stamp, report)
	return err
}

const historyColumns = "id::text, title, report_stamp, report, settings, created_at"

func scanHistory(row pgx.Row) (HistoryItem, error) {
	var item HistoryItem
	err := row.Scan(&item.ID, &item.Title, &item.Stamp, &item.Report, &item.Settings, &item.CreatedAt)
	return item, err
}

// SaveHistory claims an anonymous receipt for one account and preserves that
// claim after history deletion. Ownership checks and insertion are atomic.
func (s *Store) SaveHistory(ctx context.Context, accountID int64, digest, browserDigest []byte, id, title string, settings *HistoryImageSettings) (HistoryItem, error) {
	return scanHistory(s.Pool.QueryRow(ctx, `
		WITH owned AS (
			UPDATE analysis_save_receipts SET account_id=$1
			WHERE digest=$2 AND browser_digest=$3 AND expires_at>now() AND (account_id IS NULL OR account_id=$1)
			RETURNING report_stamp, report
		)
		INSERT INTO account_history(id, account_id, report_stamp, title, report, settings)
		SELECT $4, $1, report_stamp, $5, report, $6 FROM owned
		ON CONFLICT (account_id, report_stamp) DO UPDATE SET settings=COALESCE(EXCLUDED.settings, account_history.settings)
		RETURNING `+historyColumns, accountID, digest, browserDigest, id, title, settings))
}

func (s *Store) History(ctx context.Context, accountID int64, cursor *HistoryCursor, limit int) ([]HistoryItem, error) {
	var timestamp *time.Time
	var id *string
	if cursor != nil {
		timestamp, id = &cursor.CreatedAt, &cursor.ID
	}
	rows, err := s.Pool.Query(ctx, `
		SELECT `+historyColumns+` FROM account_history
		WHERE account_id=$1 AND ($2::timestamptz IS NULL OR (created_at, id)<($2, $3::uuid))
		ORDER BY created_at DESC, id DESC LIMIT $4`, accountID, timestamp, id, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]HistoryItem, 0, limit)
	for rows.Next() {
		item, err := scanHistory(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *Store) HistoryItem(ctx context.Context, accountID int64, id string) (HistoryItem, error) {
	return scanHistory(s.Pool.QueryRow(ctx, "SELECT "+historyColumns+" FROM account_history WHERE account_id=$1 AND id=$2", accountID, id))
}

func (s *Store) UpdateHistorySettings(ctx context.Context, accountID int64, id string, settings HistoryImageSettings) (HistoryItem, error) {
	return scanHistory(s.Pool.QueryRow(ctx, "UPDATE account_history SET settings=$3 WHERE account_id=$1 AND id=$2 RETURNING "+historyColumns, accountID, id, settings))
}

func (s *Store) DeleteHistoryItem(ctx context.Context, accountID int64, id string) (bool, error) {
	tag, err := s.Pool.Exec(ctx, "DELETE FROM account_history WHERE account_id=$1 AND id=$2", accountID, id)
	return tag.RowsAffected() != 0, err
}
