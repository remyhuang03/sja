package store

import (
	"bytes"
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/remyhuang03/sja/backend/internal/analyzer"
)

var ErrShowcaseVersionExists = errors.New("showcase version already exists")

type ShowcasePage struct {
	ID           string    `json:"id"`
	Title        string    `json:"title"`
	Description  string    `json:"description"`
	ProjectURL   string    `json:"project_url"`
	Published    bool      `json:"published"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
	VersionCount int       `json:"version_count"`
}

type ShowcasePatch struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	ProjectURL  *string `json:"project_url"`
	Published   *bool   `json:"published"`
}

type ShowcaseVersion struct {
	ID            string                `json:"id"`
	Version       string                `json:"version"`
	Notes         string                `json:"notes"`
	CreatedAt     time.Time             `json:"created_at"`
	Report        *analyzer.Report      `json:"report,omitempty"`
	Settings      *HistoryImageSettings `json:"settings,omitempty"`
	requestDigest []byte
}

type ShowcaseSource struct {
	HistoryID                    string
	ReceiptDigest, BrowserDigest []byte
}

const showcaseColumns = "id::text, title, description, project_url, published, created_at, updated_at"
const showcaseVersionColumns = "id::text, version, notes, created_at, report, settings, request_digest"

func scanShowcasePage(row pgx.Row) (ShowcasePage, error) {
	var page ShowcasePage
	err := row.Scan(&page.ID, &page.Title, &page.Description, &page.ProjectURL, &page.Published, &page.CreatedAt, &page.UpdatedAt, &page.VersionCount)
	return page, err
}

func scanShowcaseVersion(row pgx.Row) (ShowcaseVersion, error) {
	var version ShowcaseVersion
	err := row.Scan(&version.ID, &version.Version, &version.Notes, &version.CreatedAt, &version.Report, &version.Settings, &version.requestDigest)
	return version, err
}

func (s *Store) CreateShowcase(ctx context.Context, accountID int64, id, title, description, projectURL string) (ShowcasePage, error) {
	return scanShowcasePage(s.Pool.QueryRow(ctx, `
		INSERT INTO showcase_pages(id,account_id,title,description,project_url)
		VALUES($1,$2,$3,$4,$5) RETURNING `+showcaseColumns+`,0`, id, accountID, title, description, projectURL))
}

func (s *Store) Showcases(ctx context.Context, accountID int64) ([]ShowcasePage, error) {
	rows, err := s.Pool.Query(ctx, `SELECT `+showcaseColumns+`,
		(SELECT count(*) FROM showcase_versions WHERE showcase_id=showcase_pages.id)
		FROM showcase_pages WHERE account_id=$1 ORDER BY updated_at DESC,id`, accountID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []ShowcasePage{}
	for rows.Next() {
		page, err := scanShowcasePage(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, page)
	}
	return items, rows.Err()
}

func (s *Store) Showcase(ctx context.Context, accountID *int64, id string) (ShowcasePage, []ShowcaseVersion, error) {
	var page ShowcasePage
	var versions []ShowcaseVersion
	// Publication and its version history must be read from the same database snapshot.
	err := s.Pool.QueryRow(ctx, `SELECT `+showcaseColumns+`,
		(SELECT COALESCE(jsonb_agg(to_jsonb(v) - ARRAY['request_digest','sequence','showcase_id'] ORDER BY sequence DESC), '[]'::jsonb)
		 FROM showcase_versions v WHERE v.showcase_id=showcase_pages.id)
		FROM showcase_pages WHERE id=$1 AND (account_id=$2 OR ($2 IS NULL AND published))`, id, accountID).
		Scan(&page.ID, &page.Title, &page.Description, &page.ProjectURL, &page.Published, &page.CreatedAt, &page.UpdatedAt, &versions)
	page.VersionCount = len(versions)
	return page, versions, err
}

func (s *Store) showcaseVersions(ctx context.Context, id string) ([]ShowcaseVersion, error) {
	rows, err := s.Pool.Query(ctx, "SELECT "+showcaseVersionColumns+" FROM showcase_versions WHERE showcase_id=$1 ORDER BY sequence DESC", id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []ShowcaseVersion{}
	for rows.Next() {
		item, err := scanShowcaseVersion(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *Store) EditShowcase(ctx context.Context, accountID int64, id string, patch ShowcasePatch) (ShowcasePage, []ShowcaseVersion, error) {
	page, err := scanShowcasePage(s.Pool.QueryRow(ctx, `
		UPDATE showcase_pages SET title=COALESCE($3,title),description=COALESCE($4,description),
			project_url=COALESCE($5,project_url),published=COALESCE($6,published),updated_at=clock_timestamp()
		WHERE id=$1 AND account_id=$2
		RETURNING `+showcaseColumns+`,(SELECT count(*) FROM showcase_versions WHERE showcase_id=$1)`,
		id, accountID, patch.Title, patch.Description, patch.ProjectURL, patch.Published))
	if err != nil {
		return page, nil, err
	}
	versions, err := s.showcaseVersions(ctx, page.ID)
	return page, versions, err
}

func (s *Store) DeleteShowcase(ctx context.Context, accountID int64, id string) (bool, error) {
	tag, err := s.Pool.Exec(ctx, "DELETE FROM showcase_pages WHERE account_id=$1 AND id=$2", accountID, id)
	return tag.RowsAffected() != 0, err
}

// CreateShowcaseVersion copies a trusted source under the current account lock.
func (s *Store) CreateShowcaseVersion(ctx context.Context, accountID int64, pageID string, item ShowcaseVersion, source ShowcaseSource, requestDigest []byte) (ShowcaseVersion, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return item, err
	}
	defer tx.Rollback(ctx)
	var authorized int
	err = tx.QueryRow(ctx, "SELECT 1 FROM showcase_pages WHERE id=$1 AND account_id=$2 FOR UPDATE", pageID, accountID).Scan(&authorized)
	if err != nil {
		return item, err
	}
	existing, err := scanShowcaseVersion(tx.QueryRow(ctx, "SELECT "+showcaseVersionColumns+" FROM showcase_versions WHERE showcase_id=$1 AND version=$2", pageID, item.Version))
	if err == nil {
		if bytes.Equal(existing.requestDigest, requestDigest) {
			return existing, nil
		}
		return item, ErrShowcaseVersionExists
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return item, err
	}
	err = nil
	var storedSettings *HistoryImageSettings
	if source.HistoryID != "" {
		err = tx.QueryRow(ctx, "SELECT report,settings FROM account_history WHERE id=$1 AND account_id=$2", source.HistoryID, accountID).Scan(&item.Report, &storedSettings)
	} else if source.ReceiptDigest != nil {
		err = tx.QueryRow(ctx, `
			UPDATE analysis_save_receipts SET account_id=$1
			WHERE digest=$2 AND browser_digest=$3 AND expires_at>now() AND (account_id IS NULL OR account_id=$1)
			RETURNING report`, accountID, source.ReceiptDigest, source.BrowserDigest).Scan(&item.Report)
	}
	if err != nil {
		return item, err
	}
	if item.Settings == nil {
		item.Settings = storedSettings
	}
	if item.Report != nil {
		bounded := analyzer.SVGStats(*item.Report)
		bounded.CoreVersion, bounded.Format = item.Report.CoreVersion, item.Report.Format
		item.Report = &bounded
	}
	saved, err := scanShowcaseVersion(tx.QueryRow(ctx, `
		INSERT INTO showcase_versions(id,showcase_id,version,notes,report,settings,request_digest)
		VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING `+showcaseVersionColumns,
		item.ID, pageID, item.Version, item.Notes, item.Report, item.Settings, requestDigest))
	if err != nil {
		return item, err
	}
	if _, err := tx.Exec(ctx, "UPDATE showcase_pages SET updated_at=clock_timestamp() WHERE id=$1", pageID); err != nil {
		return item, err
	}
	return saved, tx.Commit(ctx)
}

func (s *Store) ShowcaseVersion(ctx context.Context, accountID *int64, pageID string, versionID *string) (ShowcaseVersion, error) {
	return scanShowcaseVersion(s.Pool.QueryRow(ctx, `
		SELECT `+showcaseVersionColumns+` FROM showcase_versions WHERE showcase_id IN (
			SELECT id FROM showcase_pages WHERE id=$1 AND (account_id=$2 OR ($2 IS NULL AND published))
		) AND report IS NOT NULL AND ($3::uuid IS NULL OR id=$3) ORDER BY sequence DESC LIMIT 1`, pageID, accountID, versionID))
}

func (s *Store) ShowcaseCard(ctx context.Context, id string) (title, description, latest string, count int, err error) {
	err = s.Pool.QueryRow(ctx, `
		SELECT p.title,p.description,COALESCE((SELECT version FROM showcase_versions WHERE showcase_id=p.id ORDER BY sequence DESC LIMIT 1),''),
			(SELECT count(report) FROM showcase_versions WHERE showcase_id=p.id)
		FROM showcase_pages p WHERE p.id=$1 AND p.published`, id).Scan(&title, &description, &latest, &count)
	return
}
