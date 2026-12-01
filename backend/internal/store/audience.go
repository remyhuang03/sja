package store

import "context"

type AudienceDay struct {
	Date    string `json:"date"`
	Readers int64  `json:"readers"`
	Embeds  int64  `json:"embeds"`
}

type Audience struct {
	Readers int64         `json:"readers"`
	Embeds  int64         `json:"embeds"`
	Days    []AudienceDay `json:"days"`
}

const utcToday = "(now() AT TIME ZONE 'UTC')::date"

func (s *Store) RecordReader(ctx context.Context, stamp string, visitor []byte) error {
	_, err := s.Pool.Exec(ctx, "INSERT INTO report_visitors VALUES ($1,"+utcToday+",$2) ON CONFLICT DO NOTHING", stamp, visitor)
	return err
}

func (s *Store) RecordEmbed(ctx context.Context, stamp string) error {
	_, err := s.Pool.Exec(ctx, "INSERT INTO report_embeds VALUES ($1,"+utcToday+",1) ON CONFLICT (stamp,visit_day) DO UPDATE SET loads=report_embeds.loads+1", stamp)
	return err
}

func (s *Store) ReceiptReport(ctx context.Context, owner, receipt []byte, accountID int64) (string, error) {
	var stamp string
	err := s.Pool.QueryRow(ctx, `SELECT report_stamp FROM analysis_save_receipts WHERE browser_digest=$1 AND digest=$2 AND expires_at>now() AND (account_id IS NULL OR account_id=$3)`, owner, receipt, accountID).Scan(&stamp)
	return stamp, err
}

func (s *Store) ReportAudience(ctx context.Context, stamp string) (Audience, error) {
	var result Audience
	rows, err := s.Pool.Query(ctx, `
		WITH recent AS (SELECT visit_day, visitor FROM report_visitors WHERE stamp=$1 AND visit_day BETWEEN `+utcToday+`-29 AND `+utcToday+`),
		readers AS (SELECT visit_day, count(*) AS n FROM recent GROUP BY visit_day),
		total AS (SELECT count(DISTINCT visitor) AS n FROM recent)
		SELECT to_char(`+utcToday+`-offset_days,'YYYY-MM-DD'), coalesce(readers.n,0), coalesce(embeds.loads,0), total.n
		FROM generate_series(29,0,-1) AS offsets(offset_days) CROSS JOIN total
		LEFT JOIN readers ON readers.visit_day=`+utcToday+`-offset_days
		LEFT JOIN report_embeds embeds ON embeds.stamp=$1 AND embeds.visit_day=`+utcToday+`-offset_days
		ORDER BY offset_days DESC`, stamp)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		var day AudienceDay
		if err := rows.Scan(&day.Date, &day.Readers, &day.Embeds, &result.Readers); err != nil {
			return result, err
		}
		result.Days = append(result.Days, day)
		result.Embeds += day.Embeds
	}
	return result, rows.Err()
}

func (s *Store) CleanupAudience(ctx context.Context) error {
	_, err := s.Pool.Exec(ctx, `DELETE FROM report_visitors WHERE visit_day < `+utcToday+`-29; DELETE FROM report_embeds WHERE visit_day < `+utcToday+`-29`)
	return err
}

func (s *Store) AccountReportStamp(ctx context.Context, accountID int64, id string) (string, error) {
	var stamp string
	err := s.Pool.QueryRow(ctx, "SELECT report_stamp FROM account_history WHERE account_id=$1 AND id=$2", accountID, id).Scan(&stamp)
	return stamp, err
}

func (s *Store) ShowcaseVisible(ctx context.Context, id string) (bool, error) {
	var ok bool
	err := s.Pool.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM showcase_pages WHERE id=$1 AND published)", id).Scan(&ok)
	return ok, err
}

func (s *Store) OwnsShowcase(ctx context.Context, id string, accountID int64) error {
	var one int
	return s.Pool.QueryRow(ctx, "SELECT 1 FROM showcase_pages WHERE id=$1 AND account_id=$2", id, accountID).Scan(&one)
}
