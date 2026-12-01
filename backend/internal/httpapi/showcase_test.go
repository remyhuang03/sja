package httpapi

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/remyhuang03/sja/backend/internal/analyzer"
)

func TestShowcasePublishingAndVersionSnapshots(t *testing.T) {
	db := authTestStore(t)
	ctx := context.Background()
	api := New(db, t.TempDir(), "")
	api.Accounts = &AccountConfig{
		Secret: []byte(strings.Repeat("k", 32)),
		Send:   func(context.Context, string, string, string) error { return nil },
	}
	handler := api.Handler()
	newSession := func(email string) (*http.Cookie, int64) {
		t.Helper()
		var id int64
		if err := db.Pool.QueryRow(ctx, "INSERT INTO accounts(email) VALUES($1) RETURNING id", email).Scan(&id); err != nil {
			t.Fatal(err)
		}
		token := randomToken()
		if _, err := db.Pool.Exec(ctx, "INSERT INTO account_sessions(digest,account_id,expires_at) VALUES($1,$2,now()+interval '1 day')", tokenDigest(token), id); err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("GET", "https://sja.example.test/api/account", nil)
		return api.cookie(req, sessionCookie, token, accountCookieAge), id
	}
	owner, ownerID := newSession("owner@example.test")
	other, _ := newSession("other@example.test")
	call := func(method, path, body string, client *http.Cookie, extra ...*http.Cookie) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "https://sja.example.test"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-SJA-Locale", "en")
		if client != nil {
			req.AddCookie(client)
		}
		for _, cookie := range extra {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	status := func(rec *httptest.ResponseRecorder, want int) {
		t.Helper()
		if rec.Code != want {
			t.Fatalf("status %d, want %d: %s", rec.Code, want, rec.Body.String())
		}
	}
	decode := func(rec *httptest.ResponseRecorder, dst any) {
		t.Helper()
		if err := json.Unmarshal(rec.Body.Bytes(), dst); err != nil {
			t.Fatal(err)
		}
	}

	draft := showcasePayload{}
	const initialDescription = "    first example\n\n## 説明 ✨\n**Hello** [Play](https://example.test/link)  \n"
	create, err := json.Marshal(map[string]string{"title": "演示 <script>", "description": initialDescription, "project_url": "https://example.test/game"})
	if err != nil {
		t.Fatal(err)
	}
	rec := call("POST", "/api/showcases", string(create), owner)
	status(rec, 201)
	decode(rec, &draft)
	if draft.ID == "" || draft.Published || len(draft.Versions) != 0 {
		t.Fatal("new showcase page is not a draft")
	}
	if draft.Description != initialDescription {
		t.Fatalf("creation changed Markdown whitespace: %q", draft.Description)
	}
	private, public := "/api/showcases/"+draft.ID, "/api/showcase/"+draft.ID
	status(call("GET", public, "", nil), 404)
	status(call("GET", public+"/card.svg", "", nil), 404)
	status(call("GET", private, "", other), 404)
	status(call("PATCH", private, `{"published":true}`, other), 404)
	status(call("PATCH", private, `{"project_url":"javascript:alert(1)"}`, owner), 400)
	const revisedDescription = "\tupdated example\n\n## 説明 ✨\n**Hello** [Play](https://example.test/link)  \n"
	publish, err := json.Marshal(map[string]any{"description": revisedDescription, "published": true})
	if err != nil {
		t.Fatal(err)
	}
	status(call("PATCH", private, string(publish), owner), 200)
	rec = call("GET", public, "", nil)
	status(rec, 200)
	var published showcasePayload
	decode(rec, &published)
	if published.Description != revisedDescription {
		t.Fatalf("publishing changed Markdown whitespace: %q", published.Description)
	}
	status(call("GET", public+"/latest.svg", "", nil), 404)
	card := call("GET", public+"/card.svg", "", nil)
	status(card, 200)
	if card.Header().Get("Cache-Control") != "no-cache" || card.Header().Get("ETag") == "" ||
		!strings.Contains(card.Body.String(), "Hello Play") || strings.Contains(card.Body.String(), "<script>") ||
		strings.Contains(card.Body.String(), "https://example.test/link") {
		t.Fatal("unexpected card output", card.Body.String())
	}
	revalidate := func(etag string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", "https://sja.example.test"+public+"/card.svg", nil)
		req.Header.Set("X-SJA-Locale", "en")
		req.Header.Set("If-None-Match", etag)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	status(revalidate(card.Header().Get("ETag")), 304)

	historyID := randomID()
	if _, err := db.Pool.Exec(ctx, `INSERT INTO account_history(id,account_id,report_stamp,title,report,settings)
		VALUES($1,$2,'private-source.svg','Hidden Filename.bcm', jsonb_build_object('total_block_count',42,'valid_block_count',35,
			'category_count',(SELECT jsonb_object_agg('extra_' || g,1) FROM generate_series(1,60) g)),
			'{"mode":"summary","order":"asc","theme":"light","details":"extended"}')`, historyID, ownerID); err != nil {
		t.Fatal(err)
	}
	otherDraft := showcasePayload{}
	rec = call("POST", "/api/showcases", `{"title":"Other page"}`, other)
	status(rec, 201)
	decode(rec, &otherDraft)
	body := `{"version":"v1","notes":"Public notes","history_id":"` + historyID + `"}`
	status(call("POST", "/api/showcases/"+otherDraft.ID+"/versions", body, other), 404)
	results := make(chan *httptest.ResponseRecorder, 2)
	for range 2 {
		go func() { results <- call("POST", private+"/versions", body, owner) }()
	}
	var versions [2]showcaseVersionPayload
	for i := range versions {
		rec = <-results
		status(rec, 200)
		decode(rec, &versions[i])
	}
	v1 := versions[0]
	if v1.ID != versions[1].ID || v1.Report == nil || v1.Report.TotalBlockCount != 42 ||
		len(v1.Report.CategoryCount) > 35 || v1.Settings == nil || v1.Settings.Mode != "summary" ||
		v1.Settings.Details == nil || *v1.Settings.Details != "extended" {
		t.Fatal("snapshot was not repeatable or lost trusted report settings")
	}
	status(call("POST", private+"/versions", strings.Replace(body, "Public notes", "Different notes", 1), owner), 409)
	status(call("DELETE", "/api/history/"+historyID, "", owner), 204)
	status(call("POST", private+"/versions", body, owner), 200)
	rec = call("GET", public+"/latest.svg", "", nil)
	status(rec, 302)
	reportURL := rec.Header().Get("Location")
	if reportURL == "" || rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("latest report alias is not revalidated")
	}
	image := call("GET", reportURL, "", nil)
	status(image, 200)
	if !strings.Contains(image.Body.String(), "42") {
		t.Fatal("published snapshot did not survive private history removal")
	}
	detail := call("GET", public, "", nil)
	status(detail, 200)
	if strings.Contains(detail.Body.String(), historyID) || strings.Contains(detail.Body.String(), "Hidden Filename") || strings.Contains(detail.Body.String(), "private-source") {
		t.Fatal("public response exposed private history fields")
	}

	textOnly := call("POST", private+"/versions", `{"version":"v2","notes":"Release announcement"}`, owner)
	status(textOnly, 200)
	if strings.Contains(textOnly.Body.String(), `"report":`) {
		t.Fatal("text release unexpectedly acquired report data")
	}
	rec = call("GET", public+"/latest.svg", "", nil)
	status(rec, 302)
	if rec.Header().Get("Location") != reportURL {
		t.Fatal("text-only release displaced latest report")
	}
	card = call("GET", public+"/card.svg", "", nil)
	status(card, 200)
	if !strings.Contains(card.Body.String(), "Latest version v2") || !strings.Contains(card.Body.String(), "1 report") {
		t.Fatal("card did not update published version metadata")
	}
	upload := httptest.NewRequest("POST", "https://sja.example.test/api/v2/analyze", nil)
	upload.AddCookie(owner)
	receiptResponse := httptest.NewRecorder()
	receipt := api.prepareHistorySave(receiptResponse, upload, "private-receipt.svg", analyzer.Report{TotalBlockCount: 9})
	browser := receiptResponse.Result().Cookies()
	if receipt == "" || len(browser) != 1 {
		t.Fatal("could not create a browser-bound analysis receipt")
	}
	body = `{"version":"v3","save_token":"` + receipt + `","settings":{"mode":"classic","order":"asc","theme":"light"}}`
	status(call("POST", "/api/showcases/"+otherDraft.ID+"/versions", body, other, browser[0]), 404)
	status(call("POST", private+"/versions", body, owner), 404)
	status(call("POST", private+"/versions", body, owner, browser[0]), 200)
	rec = call("GET", public+"/latest.svg", "", nil)
	status(rec, 302)
	if rec.Header().Get("Location") == reportURL {
		t.Fatal("latest report alias did not update after attachment")
	}
	status(call("PATCH", private, `{"published":false}`, owner), 200)
	status(call("GET", public, "", nil), 404)
	status(call("GET", reportURL, "", nil), 404)
	status(call("GET", public+"/latest.svg", "", nil), 404)
	status(revalidate(card.Header().Get("ETag")), 404)
	status(call("GET", v1.ImageURL, "", owner), 200)
	status(call("GET", v1.ImageURL, "", other), 404)
	status(call("DELETE", private, "", other), 404)
	status(call("DELETE", private, "", owner), 204)
	status(call("GET", private, "", owner), 404)
	var versionsLeft int
	if err := db.Pool.QueryRow(ctx, "SELECT count(*) FROM showcase_versions WHERE showcase_id=$1", draft.ID).Scan(&versionsLeft); err != nil || versionsLeft != 0 {
		t.Fatalf("deleted page retained %d versions: %v", versionsLeft, err)
	}
}

func TestShowcaseCardUnicodeAndEscaping(t *testing.T) {
	svg := renderShowcaseCard(strings.Repeat("猫", 110), strings.Repeat("遊んでね", 130), "<svg onload=x>", 2, "ja")
	decoder := xml.NewDecoder(strings.NewReader(string(svg)))
	for {
		if _, err := decoder.Token(); err != nil {
			if err != io.EOF {
				t.Fatal(err)
			}
			break
		}
	}
	text := string(svg)
	if strings.Contains(text, "<svg onload=") || !strings.Contains(text, "…") || !strings.Contains(text, "レポート 2 件") {
		t.Fatal(text)
	}
}
