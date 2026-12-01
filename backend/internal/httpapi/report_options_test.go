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
		Token          string                       `json:"token"`
		CategoryLabels map[string]map[string]string `json:"category_labels"`
	}
	if err := json.Unmarshal(accepted.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if accepted.Code != http.StatusOK || result.Token == "" || result.CategoryLabels["motion"]["label"] != "Motion" {
		t.Fatalf("analysis returned %d %s", accepted.Code, accepted.Body)
	}
	svg := httptest.NewRecorder()
	handler.ServeHTTP(svg, httptest.NewRequest("GET", result.Token, nil))
	if svg.Code != http.StatusOK || !strings.Contains(svg.Body.String(), "#f7f4ff") || strings.Contains(svg.Body.String(), "Categories") {
		t.Fatalf("report returned %d %s", svg.Code, svg.Body)
	}
}
