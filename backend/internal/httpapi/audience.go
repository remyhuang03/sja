package httpapi

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

func (s *Server) registerAudience(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/showcase/{id}/visit", s.accountMutation(s.showcaseVisit))
	mux.HandleFunc("POST /api/reports/{stamp}/visit", s.accountMutation(s.reportVisit))
	mux.HandleFunc("POST /api/reports/audience", s.accountMutation(s.reportAudience))
	mux.HandleFunc("GET /api/report-embed", s.reportEmbed)
}

func measureRequest(r *http.Request) bool {
	return r.Header.Get("DNT") != "1" && r.Header.Get("Sec-GPC") != "1" &&
		!strings.Contains(strings.ToLower(r.Header.Get("Sec-Purpose")+" "+r.Header.Get("Purpose")), "prefetch")
}

func (s *Server) reportVisit(w http.ResponseWriter, r *http.Request) {
	stamp := r.PathValue("stamp")
	if !reportName.MatchString(stamp) {
		http.NotFound(w, r)
		return
	}
	if _, err := os.Stat(filepath.Join(s.DataDir, "reports", stamp)); err != nil {
		http.NotFound(w, r)
		return
	}
	s.recordVisit(w, r, stamp)
}

func (s *Server) showcaseVisit(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !uuidName.MatchString(id) || s.Store == nil {
		http.NotFound(w, r)
		return
	}
	exists, err := s.Store.ShowcaseVisible(r.Context(), id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !exists {
		http.NotFound(w, r)
		return
	}
	s.recordVisit(w, r, "showcase/"+id)
}

func (s *Server) recordVisit(w http.ResponseWriter, r *http.Request, stamp string) {
	w.Header().Set("Cache-Control", "no-store")
	if measureRequest(r) && s.accountsAvailable() {
		// The short-lived pseudonym is different for each report; source headers are never stored.
		digest := s.authDigest("report-reader", stamp+"\x00"+s.browserIP(r)+"\x00"+r.UserAgent())
		ctx, cancel := context.WithTimeout(r.Context(), 250*time.Millisecond)
		defer cancel()
		_ = s.Store.RecordReader(ctx, stamp, digest)
	}
	w.WriteHeader(http.StatusNoContent)
}

// Count only successful image responses through the explicit public embed route.
type embedWriter struct {
	http.ResponseWriter
	counted     bool
	wroteHeader bool
}

func (w *embedWriter) WriteHeader(code int) {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	w.counted = code == http.StatusOK || code == http.StatusNotModified
	if w.Header().Get("Cache-Control") != "no-cache" {
		w.Header().Set("Cache-Control", "private, no-store")
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *embedWriter) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(p)
}

func (s *Server) reportEmbed(w http.ResponseWriter, r *http.Request) {
	s.countEmbed(w, r, r.URL.Query().Get("stamp"), s.report)
}

func (s *Server) countedCard(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("preview") == "1" {
			next(w, r)
			return
		}
		s.countEmbed(w, r, "showcase/"+r.PathValue("id"), next)
	}
}

func (s *Server) countEmbed(w http.ResponseWriter, r *http.Request, key string, next http.HandlerFunc) {
	rec := &embedWriter{ResponseWriter: w}
	next(rec, r)
	if rec.counted && r.Method == http.MethodGet && s.accountsAvailable() && measureRequest(r) {
		ctx, cancel := context.WithTimeout(r.Context(), 250*time.Millisecond)
		defer cancel()
		_ = s.Store.RecordEmbed(ctx, key)
	}
}

func (s *Server) reportAudience(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.accountsAvailable() {
		http.NotFound(w, r)
		return
	}
	var input struct {
		Receipt    string `json:"save_token"`
		ID         string `json:"id"`
		ShowcaseID string `json:"showcase_id"`
	}
	if !readAccountJSON(w, r, &input) {
		return
	}
	account, err := s.accountForRequest(r)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		s.internal(w, err)
		return
	}
	var stamp string
	switch {
	case input.ShowcaseID != "" && input.ID == "" && input.Receipt == "" && account.ID != 0 && uuidName.MatchString(input.ShowcaseID):
		err = s.Store.OwnsShowcase(r.Context(), input.ShowcaseID, account.ID)
		stamp = "showcase/" + input.ShowcaseID
	case input.ShowcaseID == "" && input.ID != "" && input.Receipt == "" && account.ID != 0 && uuidName.MatchString(input.ID):
		stamp, err = s.Store.AccountReportStamp(r.Context(), account.ID, input.ID)
	case input.ShowcaseID == "" && input.Receipt != "" && input.ID == "":
		owner, receipt := s.receiptDigests(r, input.Receipt)
		if owner == nil || receipt == nil {
			http.NotFound(w, r)
			return
		}
		stamp, err = s.Store.ReceiptReport(r.Context(), owner, receipt, account.ID)
	default:
		http.NotFound(w, r)
		return
	}
	if errors.Is(err, pgx.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	result, err := s.Store.ReportAudience(r.Context(), stamp)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}
