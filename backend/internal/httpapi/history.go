package httpapi

import (
	"encoding/base64"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/remyhuang03/sja/backend/internal/analyzer"
	"github.com/remyhuang03/sja/backend/internal/localize"
	"github.com/remyhuang03/sja/backend/internal/store"
)

const historyPageSize = 50

type historyPayload struct {
	store.HistoryItem
	URL               string                            `json:"url"`
	CategoryLabels    map[string]analyzer.CategoryLabel `json:"category_labels"`
	ImageConfigurable bool                              `json:"image_configurable"`
}

func historyResponse(r *http.Request, item store.HistoryItem) historyPayload {
	return historyPayload{
		HistoryItem: item, URL: "/api/report-img?stamp=" + item.Stamp,
		CategoryLabels: analyzer.CategoryLabels(item.Report, localize.Locale(r)), ImageConfigurable: true,
	}
}

// prepareHistorySave runs after the canonical report files have been published.
// A storage failure here leaves anonymous analysis available.
func (s *Server) prepareHistorySave(w http.ResponseWriter, r *http.Request, stamp string, report analyzer.Report) string {
	if !s.accountsAvailable() {
		return ""
	}
	var accountID *int64
	account, err := s.accountForRequest(r)
	if err == nil {
		accountID = &account.ID
	} else if !errors.Is(err, pgx.ErrNoRows) {
		slog.Warn("private history receipt could not be stored")
		return ""
	}
	ownerName, ownerToken, browser := s.uploadOwner(r)
	token := randomToken()
	if err := s.Store.AddAnalysisReceipt(r.Context(), tokenDigest(token), browser, accountID, stamp, report); err != nil {
		slog.Warn("private history receipt could not be stored")
		return ""
	}
	http.SetCookie(w, s.cookie(r, uploadOwnerCookiePrefix+ownerName, ownerToken, accountCookieAge))
	return ownerName + "." + token
}

func (s *Server) uploadOwner(r *http.Request) (name, token string, digest []byte) {
	// Name the cookie by its random identity so concurrent first uploads never overwrite one another.
	prefix := s.cookie(r, uploadOwnerCookiePrefix, "", 0).Name
	for _, cookie := range r.Cookies() {
		name, ok := strings.CutPrefix(cookie.Name, prefix)
		if !ok || len(name) != 16 {
			continue
		}
		if digest := tokenDigest(cookie.Value); digest != nil && name == hex.EncodeToString(digest[:8]) {
			return name, cookie.Value, digest
		}
	}
	token = randomToken()
	digest = tokenDigest(token)
	return hex.EncodeToString(digest[:8]), token, digest
}

func (s *Server) receiptDigests(r *http.Request, receipt string) (browser, receiptDigest []byte) {
	name, token, ok := strings.Cut(receipt, ".")
	if !ok || len(name) != 16 {
		return nil, nil
	}
	if _, err := hex.DecodeString(name); err != nil {
		return nil, nil
	}
	return s.cookieDigest(r, uploadOwnerCookiePrefix+name), tokenDigest(token)
}

func (s *Server) requireAccount(w http.ResponseWriter, r *http.Request) (store.Account, bool) {
	account, err := s.accountForRequest(r)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusUnauthorized, "请先登录")
		return account, false
	}
	if err != nil {
		s.internal(w, err)
		return account, false
	}
	return account, true
}

func (s *Server) historyList(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	cursor, ok := parseHistoryCursor(r.URL.Query().Get("before"))
	if !ok {
		fail(w, http.StatusBadRequest, "历史记录分页参数无效")
		return
	}
	items, err := s.Store.History(r.Context(), account.ID, cursor, historyPageSize+1)
	if err != nil {
		s.internal(w, err)
		return
	}
	var next *string
	if len(items) > historyPageSize {
		items = items[:historyPageSize]
		item := items[len(items)-1]
		value := base64.RawURLEncoding.EncodeToString([]byte(item.CreatedAt.Format(time.RFC3339Nano) + " " + item.ID))
		next = &value
	}
	payload := make([]historyPayload, 0, len(items))
	for _, item := range items {
		payload = append(payload, historyResponse(r, item))
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": payload, "next_cursor": next})
}

func parseHistoryCursor(value string) (*store.HistoryCursor, bool) {
	if value == "" {
		return nil, true
	}
	if len(value) > 128 {
		return nil, false
	}
	bytes, err := base64.RawURLEncoding.Strict().DecodeString(value)
	if err != nil {
		return nil, false
	}
	stamp, id, ok := strings.Cut(string(bytes), " ")
	createdAt, err := time.Parse(time.RFC3339Nano, stamp)
	if !ok || err != nil || !uuidName.MatchString(id) {
		return nil, false
	}
	return &store.HistoryCursor{CreatedAt: createdAt, ID: id}, true
}

func validHistorySettings(settings *store.HistoryImageSettings) bool {
	if settings.Mode == "" || settings.Order == "" || settings.Theme == "" {
		return false
	}
	if details := settings.Details; details != nil && *details != "basic" && *details != "extended" {
		return false
	}
	values := map[string]string{"is_high_rank_cate": settings.Mode, "is_sort": settings.Order, "report_theme": settings.Theme}
	parsed, message := reportOptions(func(name string) string { return values[name] }, analyzer.SVGOptions{})
	return message == "" && parsed.Mode == settings.Mode && parsed.Order == settings.Order && parsed.Theme == settings.Theme
}

func (s *Server) historySave(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	var input struct {
		Token    string                      `json:"save_token"`
		Title    string                      `json:"title"`
		Settings *store.HistoryImageSettings `json:"settings"`
	}
	if !readAccountJSON(w, r, &input) {
		return
	}
	title := strings.TrimSpace(input.Title)
	if title == "" || utf8.RuneCountInString(title) > 160 || strings.ContainsAny(title, "\x00\r\n") {
		fail(w, http.StatusBadRequest, "请填写 1 至 160 个字符的报告标题")
		return
	}
	if input.Settings != nil && !validHistorySettings(input.Settings) {
		fail(w, http.StatusBadRequest, "报告图片设置无效")
		return
	}
	browser, digest := s.receiptDigests(r, input.Token)
	if browser == nil || digest == nil {
		fail(w, http.StatusNotFound, "报告无法保存或保存凭证已过期")
		return
	}
	item, err := s.Store.SaveHistory(r.Context(), account.ID, digest, browser, randomID(), title, input.Settings)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "报告无法保存或保存凭证已过期")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, historyResponse(r, item))
}

func (s *Server) historyRead(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidName.MatchString(id) {
		fail(w, http.StatusNotFound, "历史报告不存在")
		return
	}
	item, err := s.Store.HistoryItem(r.Context(), account.ID, id)
	s.writeHistoryItem(w, r, item, err)
}

func (s *Server) historyUpdate(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidName.MatchString(id) {
		fail(w, http.StatusNotFound, "历史报告不存在")
		return
	}
	var input struct {
		Settings store.HistoryImageSettings `json:"settings"`
	}
	if !readAccountJSON(w, r, &input) {
		return
	}
	if !validHistorySettings(&input.Settings) {
		fail(w, http.StatusBadRequest, "报告图片设置无效")
		return
	}
	item, err := s.Store.UpdateHistorySettings(r.Context(), account.ID, id, input.Settings)
	s.writeHistoryItem(w, r, item, err)
}

func (s *Server) writeHistoryItem(w http.ResponseWriter, r *http.Request, item store.HistoryItem, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "历史报告不存在")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, historyResponse(r, item))
}

func (s *Server) historyDelete(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidName.MatchString(id) {
		fail(w, http.StatusNotFound, "历史报告不存在")
		return
	}
	removed, err := s.Store.DeleteHistoryItem(r.Context(), account.ID, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !removed {
		fail(w, http.StatusNotFound, "历史报告不存在")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}
