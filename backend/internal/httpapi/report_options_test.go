package httpapi

import (
	"bytes"
	"encoding/json"
	mimepart "mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAnalysisOptionsAndCategoryLabels(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "reports"), 0755); err != nil {
		t.Fatal(err)
	}
	handler := New(nil, dir, "").Handler()
	analyze := func(theme string) *httptest.ResponseRecorder {
		var body bytes.Buffer
		form := mimepart.NewWriter(&body)
		file, err := form.CreateFormFile("file", "project.json")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := file.Write([]byte(`{"targets":[{"blocks":{"a":{"opcode":"motion_movesteps","topLevel":true}}}]}`)); err != nil {
			t.Fatal(err)
		}
		if err := form.WriteField("is_high_rank_cate", "summary"); err != nil {
			t.Fatal(err)
		}
		if err := form.WriteField("report_theme", theme); err != nil {
			t.Fatal(err)
		}
		if err := form.Close(); err != nil {
			t.Fatal(err)
		}
		request := httptest.NewRequest("POST", "/api/v2/analyze", &body)
		request.Header.Set("Content-Type", form.FormDataContentType())
		request.Header.Set("X-SJA-Locale", "en")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response
	}

	rejected := analyze("sepia")
	if rejected.Code != http.StatusBadRequest || !strings.Contains(rejected.Body.String(), "Invalid report theme.") {
		t.Fatalf("invalid option returned %d %s", rejected.Code, rejected.Body)
	}
	accepted := analyze("light")
	var result struct {
		Token             string                       `json:"token"`
		CategoryLabels    map[string]map[string]string `json:"category_labels"`
		ImageConfigurable bool                         `json:"image_configurable"`
	}
	if err := json.Unmarshal(accepted.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if accepted.Code != http.StatusOK || result.Token == "" || !result.ImageConfigurable || result.CategoryLabels["motion"]["label"] != "Motion" {
		t.Fatalf("analysis returned %d %s", accepted.Code, accepted.Body)
	}
	svg := httptest.NewRecorder()
	handler.ServeHTTP(svg, httptest.NewRequest("GET", result.Token, nil))
	if svg.Code != http.StatusOK || !strings.Contains(svg.Body.String(), "#fbf8ef") || strings.Contains(svg.Body.String(), "Categories") {
		t.Fatalf("report returned %d %s", svg.Code, svg.Body)
	}

	readImage := func(suffix string) *httptest.ResponseRecorder {
		request := httptest.NewRequest("GET", result.Token+suffix, nil)
		request.Header.Set("X-SJA-Locale", "ja")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response
	}
	themeOnly := readImage("&report_theme=dark")
	if themeOnly.Code != http.StatusOK || !strings.Contains(themeOnly.Body.String(), "#18241e") || strings.Contains(themeOnly.Body.String(), "Categories") {
		t.Fatalf("theme override changed default layout: %d %s", themeOnly.Code, themeOnly.Body)
	}
	suffix := "&is_high_rank_cate=top12&is_sort=asc&report_theme=dark&report_details=extended"
	variant := readImage(suffix)
	if variant.Code != http.StatusOK || !strings.Contains(variant.Body.String(), "Motion") ||
		!strings.Contains(variant.Body.String(), "SJA Project Analysis") ||
		!strings.Contains(variant.Body.String(), "Project details") || variant.Header().Get("Content-Type") != "image/svg+xml; charset=utf-8" {
		t.Fatalf("variant lost its settings or original locale: %d %s", variant.Code, variant.Body)
	}
	if !bytes.Equal(variant.Body.Bytes(), readImage(suffix).Body.Bytes()) ||
		!bytes.Equal(svg.Body.Bytes(), readImage("").Body.Bytes()) {
		t.Fatal("preview requests changed a persisted report or returned inconsistent SVG")
	}
	if invalid := readImage("&report_theme=sepia"); invalid.Code != http.StatusBadRequest {
		t.Fatalf("invalid image variant accepted: %d", invalid.Code)
	}
	entries, err := os.ReadDir(filepath.Join(dir, "uploads"))
	if err != nil || len(entries) != 1 {
		t.Fatalf("preview must reuse analysis: %v %v", entries, err)
	}
	sidecar := httptest.NewRecorder()
	handler.ServeHTTP(sidecar, httptest.NewRequest("GET", strings.Replace(result.Token, ".svg", ".json", 1), nil))
	if sidecar.Code != http.StatusBadRequest {
		t.Fatalf("private image data is served directly: %d", sidecar.Code)
	}

}

func TestLegacyReportImageStillServed(t *testing.T) {
	dir := t.TempDir()
	name := "100_00000000-0000-4000-8000-000000000003.svg"
	if err := os.Mkdir(filepath.Join(dir, "reports"), 0755); err != nil {
		t.Fatal(err)
	}
	original := []byte(`<svg xmlns="http://www.w3.org/2000/svg"/>`)
	if err := os.WriteFile(filepath.Join(dir, "reports", name), original, 0644); err != nil {
		t.Fatal(err)
	}
	handler := New(nil, dir, "").Handler()
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest("GET", "/api/report-img?stamp="+name, nil))
	if response.Code != http.StatusOK || !bytes.Equal(response.Body.Bytes(), original) {
		t.Fatalf("legacy report changed: %d %s", response.Code, response.Body)
	}
}
