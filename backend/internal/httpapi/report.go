package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/remyhuang03/sja/backend/internal/analyzer"
)

var reportName = regexp.MustCompile(`^[0-9]+_[a-f0-9-]+\.svg$`)

type reportSnapshot struct {
	Stats   analyzer.Report     `json:"stats"`
	Options analyzer.SVGOptions `json:"options"`
}

func reportOptions(value func(string) string, options analyzer.SVGOptions) (analyzer.SVGOptions, string) {
	var ok bool
	if raw := value("is_sort"); raw != "" {
		options.Order, ok = option(raw, map[string]string{"0": "none", "1": "desc", "desc": "desc", "asc": "asc", "none": "none"})
		if !ok {
			return options, "排序参数无效"
		}
	}
	if raw := value("is_high_rank_cate"); raw != "" {
		options.Mode, ok = option(raw, map[string]string{"0": "classic", "1": "top12", "top12": "top12", "classic": "classic", "top24": "top24", "summary": "summary"})
		if !ok {
			return options, "分类参数无效"
		}
	}
	if raw := value("report_theme"); raw != "" {
		options.Theme, ok = option(raw, map[string]string{"dark": "dark", "light": "light"})
		if !ok {
			return options, "报告主题无效"
		}
	}
	if raw := value("report_details"); raw != "" {
		options.Details, ok = option(raw, map[string]string{"basic": "basic", "extended": "extended"})
		if !ok {
			return options, "报告详情选项无效"
		}
	}
	return options, ""
}

func (s *Server) saveReport(name string, report analyzer.Report, options analyzer.SVGOptions) error {
	dir := filepath.Join(s.DataDir, "reports")
	svgPath := filepath.Join(dir, name)
	dataPath := filepath.Join(dir, strings.TrimSuffix(name, ".svg")+".json")
	stats := analyzer.SVGStats(report)
	data, err := json.Marshal(reportSnapshot{Stats: stats, Options: options})
	if err != nil {
		return err
	}
	if err := os.WriteFile(dataPath, data, 0600); err != nil {
		_ = os.Remove(dataPath)
		return err
	}
	if err := os.WriteFile(svgPath, analyzer.SVG(stats, options), 0644); err != nil {
		_ = os.Remove(dataPath)
		_ = os.Remove(svgPath)
		return err
	}
	return nil
}

func (s *Server) report(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	name := query.Get("stamp")
	if !reportName.MatchString(name) {
		fail(w, http.StatusBadRequest, "报告标识无效")
		return
	}
	path := filepath.Join(s.DataDir, "reports", name)
	if !query.Has("is_sort") && !query.Has("is_high_rank_cate") && !query.Has("report_theme") && !query.Has("report_details") {
		reportHeaders(w, "public, max-age=86400, immutable")
		http.ServeFile(w, r, path)
		return
	}

	data, err := os.ReadFile(strings.TrimSuffix(path, ".svg") + ".json")
	if errors.Is(err, os.ErrNotExist) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	var snapshot reportSnapshot
	if err := json.Unmarshal(data, &snapshot); err != nil {
		s.internal(w, err)
		return
	}
	options, message := reportOptions(query.Get, snapshot.Options)
	if message != "" {
		fail(w, http.StatusBadRequest, message)
		return
	}
	svg := analyzer.SVG(snapshot.Stats, options)
	reportHeaders(w, "public, max-age=86400")
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(svg))
}

func reportHeaders(w http.ResponseWriter, cache string) {
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
	w.Header().Set("Content-Type", "image/svg+xml; charset=utf-8")
	w.Header().Set("Cache-Control", cache)
}
