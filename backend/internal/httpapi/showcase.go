package httpapi

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/remyhuang03/sja/backend/internal/analyzer"
	"github.com/remyhuang03/sja/backend/internal/localize"
	"github.com/remyhuang03/sja/backend/internal/store"
)

type showcasePayload struct {
	store.ShowcasePage
	Versions []showcaseVersionPayload `json:"versions"`
}

type showcaseVersionPayload struct {
	store.ShowcaseVersion
	CategoryLabels map[string]analyzer.CategoryLabel `json:"category_labels"`
	ImageURL       string                            `json:"image_url"`
}

func (s *Server) registerShowcaseRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/showcases", s.showcaseList)
	mux.HandleFunc("POST /api/showcases", s.accountMutation(s.showcaseCreate))
	mux.HandleFunc("GET /api/showcases/{id}", s.showcasePrivate)
	mux.HandleFunc("PATCH /api/showcases/{id}", s.accountMutation(s.showcaseEdit))
	mux.HandleFunc("DELETE /api/showcases/{id}", s.accountMutation(s.showcaseDelete))
	mux.HandleFunc("POST /api/showcases/{id}/versions", s.accountMutation(s.showcaseAddVersion))
	mux.HandleFunc("GET /api/showcases/{id}/versions/{file}", s.showcasePrivateImage)
	mux.HandleFunc("GET /api/showcase/{id}", s.showcasePublic)
	mux.HandleFunc("GET /api/showcase/{id}/versions/{file}", s.showcasePublicImage)
	mux.HandleFunc("GET /api/showcase/{id}/latest.svg", s.showcaseLatestImage)
	mux.HandleFunc("GET /api/showcase/{id}/card.svg", s.countedCard(s.showcaseCard))
}

func showcaseImageURL(pageID, versionID string, public bool) string {
	if public {
		return "/api/showcase/" + pageID + "/versions/" + versionID + ".svg"
	}
	return "/api/showcases/" + pageID + "/versions/" + versionID + ".svg"
}

func presentShowcaseVersion(r *http.Request, pageID string, version store.ShowcaseVersion, public bool) showcaseVersionPayload {
	out := showcaseVersionPayload{ShowcaseVersion: version, CategoryLabels: map[string]analyzer.CategoryLabel{}}
	if version.Report != nil {
		out.CategoryLabels = analyzer.CategoryLabels(*version.Report, localize.Locale(r))
		out.ImageURL = showcaseImageURL(pageID, version.ID, public)
	}
	return out
}

func presentShowcase(r *http.Request, page store.ShowcasePage, versions []store.ShowcaseVersion, public bool) showcasePayload {
	out := showcasePayload{ShowcasePage: page, Versions: make([]showcaseVersionPayload, 0, len(versions))}
	for _, version := range versions {
		out.Versions = append(out.Versions, presentShowcaseVersion(r, page.ID, version, public))
	}
	return out
}

func boundedShowcaseText(input string, minimum, maximum int, multiline bool) (string, bool) {
	text := strings.TrimSpace(input)
	n := utf8.RuneCountInString(text)
	if n < minimum || n > maximum {
		return "", false
	}
	for _, r := range text {
		if unicode.IsControl(r) && !(multiline && strings.ContainsRune("\n\r\t", r)) {
			return "", false
		}
	}
	return text, true
}

func validShowcaseURL(raw string) (string, bool) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", true
	}
	if len(value) > 2048 || strings.ContainsAny(value, "\\ \t\n\r") {
		return "", false
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Hostname() == "" || parsed.User != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") {
		return "", false
	}
	return parsed.String(), true
}

func validateShowcasePatch(w http.ResponseWriter, input *store.ShowcasePatch) bool {
	if input.Title != nil {
		title, ok := boundedShowcaseText(*input.Title, 1, 120, false)
		if !ok {
			fail(w, http.StatusBadRequest, "请填写 1 至 120 个字符的作品标题")
			return false
		}
		input.Title = &title
	}
	if input.Description != nil {
		description, ok := boundedShowcaseText(*input.Description, 0, 12000, true)
		if !ok {
			fail(w, http.StatusBadRequest, "作品说明不能超过 12000 个字符")
			return false
		}
		input.Description = &description
	}
	if input.ProjectURL != nil {
		projectURL, ok := validShowcaseURL(*input.ProjectURL)
		if !ok {
			fail(w, http.StatusBadRequest, "作品链接无效")
			return false
		}
		input.ProjectURL = &projectURL
	}
	return true
}

func (s *Server) showcaseList(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	items, err := s.Store.Showcases(r.Context(), account.ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) showcaseCreate(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	var input struct {
		Title       string `json:"title"`
		Description string `json:"description"`
		ProjectURL  string `json:"project_url"`
	}
	if !readBoundedJSON(w, r, &input, 64<<10) {
		return
	}
	patch := store.ShowcasePatch{Title: &input.Title, Description: &input.Description, ProjectURL: &input.ProjectURL}
	if !validateShowcasePatch(w, &patch) {
		return
	}
	page, err := s.Store.CreateShowcase(r.Context(), account.ID, randomID(), *patch.Title, *patch.Description, *patch.ProjectURL)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, presentShowcase(r, page, nil, false))
}

func showcaseID(w http.ResponseWriter, r *http.Request) string {
	id := r.PathValue("id")
	if !uuidName.MatchString(id) {
		fail(w, http.StatusNotFound, "作品页不存在")
		return ""
	}
	return id
}

func (s *Server) showcasePrivate(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if ok {
		s.readShowcase(w, r, &account.ID)
	}
}

func (s *Server) showcasePublic(w http.ResponseWriter, r *http.Request) {
	s.readShowcase(w, r, nil)
}

func (s *Server) readShowcase(w http.ResponseWriter, r *http.Request, accountID *int64) {
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	if s.Store == nil {
		fail(w, http.StatusServiceUnavailable, "数据库尚未就绪")
		return
	}
	page, versions, err := s.Store.Showcase(r.Context(), accountID, id)
	if s.showcaseResult(w, err) {
		writeJSON(w, http.StatusOK, presentShowcase(r, page, versions, accountID == nil))
	}
}

func (s *Server) showcaseEdit(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	var input store.ShowcasePatch
	if !readBoundedJSON(w, r, &input, 64<<10) || !validateShowcasePatch(w, &input) {
		return
	}
	page, versions, err := s.Store.EditShowcase(r.Context(), account.ID, id, input)
	if s.showcaseResult(w, err) {
		writeJSON(w, http.StatusOK, presentShowcase(r, page, versions, false))
	}
}

func (s *Server) showcaseDelete(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	removed, err := s.Store.DeleteShowcase(r.Context(), account.ID, id)
	if !s.showcaseResult(w, err) {
		return
	}
	if !removed {
		fail(w, http.StatusNotFound, "作品页不存在")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) showcaseAddVersion(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if !ok {
		return
	}
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	var input struct {
		Version   string                      `json:"version"`
		Notes     string                      `json:"notes"`
		HistoryID string                      `json:"history_id"`
		SaveToken string                      `json:"save_token"`
		Settings  *store.HistoryImageSettings `json:"settings"`
	}
	if !readBoundedJSON(w, r, &input, 8<<10) {
		return
	}
	if input.Version, ok = boundedShowcaseText(input.Version, 1, 40, false); !ok {
		fail(w, http.StatusBadRequest, "请填写 1 至 40 个字符的版本号")
		return
	}
	if input.Notes, ok = boundedShowcaseText(input.Notes, 0, 1000, true); !ok {
		fail(w, http.StatusBadRequest, "版本说明不能超过 1000 个字符")
		return
	}
	if input.Settings != nil && !validHistorySettings(input.Settings) {
		fail(w, http.StatusBadRequest, "报告图片设置无效")
		return
	}
	if (input.HistoryID != "" && (input.SaveToken != "" || !uuidName.MatchString(input.HistoryID))) ||
		(input.HistoryID == "" && input.SaveToken == "" && input.Settings != nil) {
		fail(w, http.StatusBadRequest, "请选择一份报告作为版本来源")
		return
	}
	source := store.ShowcaseSource{HistoryID: input.HistoryID}
	if input.SaveToken != "" {
		source.BrowserDigest, source.ReceiptDigest = s.receiptDigests(r, input.SaveToken)
		if source.BrowserDigest == nil || source.ReceiptDigest == nil {
			fail(w, http.StatusNotFound, "作品页或报告不存在")
			return
		}
	}
	canonical, _ := json.Marshal(input)
	digest := sha256.Sum256(canonical)
	version := store.ShowcaseVersion{ID: randomID(), Version: input.Version, Notes: input.Notes, Settings: input.Settings}
	saved, err := s.Store.CreateShowcaseVersion(r.Context(), account.ID, id, version, source, digest[:])
	if errors.Is(err, store.ErrShowcaseVersionExists) {
		fail(w, http.StatusConflict, "此版本号已存在")
		return
	}
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "作品页或报告不存在")
		return
	}
	if s.showcaseResult(w, err) {
		writeJSON(w, http.StatusOK, presentShowcaseVersion(r, id, saved, false))
	}
}

func (s *Server) showcaseResult(w http.ResponseWriter, err error) bool {
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, http.StatusNotFound, "作品页不存在")
		return false
	}
	if err != nil {
		s.internal(w, err)
		return false
	}
	return true
}

func (s *Server) showcaseLatestImage(w http.ResponseWriter, r *http.Request) {
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	if s.Store == nil {
		fail(w, http.StatusServiceUnavailable, "数据库尚未就绪")
		return
	}
	version, err := s.Store.ShowcaseVersion(r.Context(), nil, id, nil)
	if s.showcaseResult(w, err) {
		w.Header().Set("Cache-Control", "no-store")
		http.Redirect(w, r, showcaseImageURL(id, version.ID, true), http.StatusFound)
	}
}

func (s *Server) showcasePrivateImage(w http.ResponseWriter, r *http.Request) {
	account, ok := s.requireAccount(w, r)
	if ok {
		s.showcaseVersionImage(w, r, &account.ID)
	}
}

func (s *Server) showcasePublicImage(w http.ResponseWriter, r *http.Request) {
	s.showcaseVersionImage(w, r, nil)
}

func (s *Server) showcaseVersionImage(w http.ResponseWriter, r *http.Request, accountID *int64) {
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	versionID, ok := strings.CutSuffix(r.PathValue("file"), ".svg")
	if !ok || !uuidName.MatchString(versionID) {
		fail(w, http.StatusNotFound, "作品页或报告不存在")
		return
	}
	if s.Store == nil {
		fail(w, http.StatusServiceUnavailable, "数据库尚未就绪")
		return
	}
	version, err := s.Store.ShowcaseVersion(r.Context(), accountID, id, &versionID)
	if !s.showcaseResult(w, err) {
		return
	}
	options := analyzer.SVGOptions{Mode: "top12", Order: "desc", Theme: "light", Locale: localize.Locale(r)}
	if settings := version.Settings; settings != nil {
		options.Mode, options.Order, options.Theme = settings.Mode, settings.Order, settings.Theme
		if settings.Details != nil {
			options.Details = *settings.Details
		}
	}
	svg := analyzer.SVG(analyzer.SVGStats(*version.Report), options)
	reportHeaders(w, "no-store")
	http.ServeContent(w, r, versionID+".svg", time.Time{}, bytes.NewReader(svg))
}
