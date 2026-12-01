package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/remyhuang03/sja/backend/internal/store"
)

// Called from the integration flow with a freshly analyzed private report.
func checkReportAudience(t *testing.T, handler http.Handler, image, receipt string, owner *http.Cookie) {
	imageURL, err := url.Parse(image)
	if err != nil {
		t.Fatal(err)
	}
	stamp := imageURL.Query().Get("stamp")
	visit := "/api/reports/" + stamp + "/visit"
	embed := strings.Replace(image, "report-img", "report-embed", 1)
	send := func(method, path, body, agent string, headers map[string]string, cookie *http.Cookie) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "https://sja.example.test"+path, strings.NewReader(body))
		req.Header.Set("User-Agent", agent)
		req.Header.Set("Content-Type", "application/json")
		for k, v := range headers {
			req.Header.Set(k, v)
		}
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	for _, agent := range []string{"A", "A", "B"} {
		if r := send("POST", visit, "", agent, nil, nil); r.Code != 204 {
			t.Fatal("visit", r.Code)
		}
	}
	for k, v := range map[string]string{"DNT": "1", "Sec-GPC": "1", "Sec-Purpose": "prefetch"} {
		send("POST", visit, "", "C", map[string]string{k: v}, nil)
		send("GET", embed, "", "C", map[string]string{k: v}, nil)
	}
	send("GET", image, "", "A", nil, nil)
	send("HEAD", embed, "", "A", nil, nil)
	if r := send("GET", embed, "", "A", nil, nil); r.Code != 200 || !strings.Contains(r.Header().Get("Cache-Control"), "no-store") {
		t.Fatal("embed", r.Code)
	}
	for _, cookie := range []*http.Cookie{nil, owner} {
		r := send("POST", "/api/reports/audience", `{"save_token":"`+receipt+`"}`, "", nil, cookie)
		if cookie == nil {
			if r.Code != 404 {
				t.Fatal("receipt alone granted access")
			}
			continue
		}
		var stats store.Audience
		if r.Code != 200 || json.Unmarshal(r.Body.Bytes(), &stats) != nil || len(stats.Days) != 30 || stats.Readers != 2 || stats.Embeds != 1 {
			t.Fatal("unexpected audience", r.Code, r.Body.String())
		}
		if stats.Days[29].Readers != 2 || stats.Days[29].Embeds != 1 || r.Header().Get("Cache-Control") != "no-store" {
			t.Fatal(stats.Days[29])
		}
	}
}
