package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	mimepart "mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/remyhuang03/sja/backend/internal/store"
)

var codeSyntaxForTest = regexp.MustCompile(`\b[0-9]{6}\b`)

func authTestStore(t *testing.T) *store.Store {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set TEST_DATABASE_URL to run API integration tests")
	}
	ctx := context.Background()
	root, err := store.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(root.Pool.Close)
	schema := "sja_auth_" + strings.ReplaceAll(randomID(), "-", "")
	if _, err := root.Pool.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = root.Pool.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE") })
	sep := "?"
	if strings.Contains(url, "?") {
		sep = "&"
	}
	db, err := store.Open(ctx, url+sep+"search_path="+schema)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Pool.Close)
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestAccountHistoryFlow(t *testing.T) {
	db := authTestStore(t)
	ctx := context.Background()

	api := New(db, t.TempDir(), "")
	if err := os.Mkdir(filepath.Join(api.DataDir, "reports"), 0755); err != nil {
		t.Fatal(err)
	}
	type message struct{ to, subject, body string }
	messages := make(chan message, 2)
	api.Accounts = &AccountConfig{
		Secret: []byte(strings.Repeat("k", 32)), TrustProxy: true,
		Send: func(_ context.Context, recipient, subject, body string) error {
			messages <- message{recipient, subject, body}
			return nil
		},
	}
	handler := api.Handler()
	call := func(method, path, body string, cookies ...*http.Cookie) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "https://sja.example.test"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-SJA-Locale", "en")
		for _, cookie := range cookies {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	status := func(rec *httptest.ResponseRecorder, code int) {
		t.Helper()
		if rec.Code != code {
			t.Fatalf("status %d, want %d: %s", rec.Code, code, rec.Body.String())
		}
		if rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("private response can be cached")
		}
	}
	decode := func(rec *httptest.ResponseRecorder, dst any) {
		t.Helper()
		if err := json.Unmarshal(rec.Body.Bytes(), dst); err != nil {
			t.Fatal(err)
		}
	}

	login := func(email string) *http.Cookie {
		t.Helper()
		request := call("POST", "/api/auth/code", `{"email":"`+email+`"}`)
		status(request, 202)
		var code string
		select {
		case msg := <-messages:
			code = codeSyntaxForTest.FindString(msg.body)
			if msg.to != strings.ToLower(email) || msg.subject != "Your SJA sign-in code" || len(code) != 6 {
				t.Fatal("unexpected verification message")
			}
		case <-time.After(3 * time.Second):
			t.Fatal("verification email was not sent")
		}
		second := call("POST", "/api/auth/code", `{"email":"`+email+`"}`)
		status(second, 202)
		if second.Body.String() != request.Body.String() {
			t.Fatal("resend cooldown changed the generic response")
		}
		wrong := "000000"
		if wrong == code {
			wrong = "999999"
		}
		last := call("POST", "/api/auth/session", `{"email":"`+email+`","code":"`+wrong+`"}`)
		status(last, 401)
		body := `{"email":"` + email + `","code":"` + code + `"}`
		session := call("POST", "/api/auth/session", body)
		status(session, 200)
		status(call("POST", "/api/auth/session", body), 401)
		cookies := session.Result().Cookies()
		if len(cookies) != 1 || !cookies[0].Secure || !cookies[0].HttpOnly || !strings.HasPrefix(cookies[0].Name, "__Host-") {
			t.Fatal("session cookie is not securely scoped")
		}
		select {
		case <-messages:
			t.Fatal("cooldown sent a second email")
		default:
		}
		return cookies[0]
	}
	type analyzed struct {
		SaveToken string       `json:"save_token"`
		Token     string       `json:"token"`
		Owner     *http.Cookie `json:"-"`
	}
	analyze := func(cookies ...*http.Cookie) analyzed {
		t.Helper()
		var body bytes.Buffer
		form := mimepart.NewWriter(&body)
		file, err := form.CreateFormFile("file", "example.json")
		if err != nil {
			t.Fatal(err)
		}
		_, _ = file.Write([]byte(`{"targets":[{"name":"Cat","blocks":{"a":{"opcode":"event_whenflagclicked","topLevel":true}}}]}`))
		if err := form.Close(); err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", "https://sja.example.test/api/v2/analyze", &body)
		req.Header.Set("Content-Type", form.FormDataContentType())
		for _, cookie := range cookies {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		status(rec, 200)
		res := analyzed{}
		decode(rec, &res)
		owners := rec.Result().Cookies()
		if res.SaveToken == "" || res.Token == "" || len(owners) != 1 || !owners[0].HttpOnly || !owners[0].Secure {
			t.Fatal("analysis did not return a safely bound save token")
		}
		res.Owner = owners[0]
		return res
	}

	status(call("GET", "/api/history", ""), 401)
	first, second := analyze(), analyze()
	t.Run("audience", func(t *testing.T) { checkReportAudience(t, handler, first.Token, first.SaveToken, first.Owner) })
	if first.Owner.Name == second.Owner.Name {
		t.Fatal("initial analyses overwrite one another's owner cookies")
	}
	firstUser := login("Alice@example.test")
	secondUser := login("other@example.test")
	account := call("GET", "/api/account", "", firstUser)
	status(account, 200)
	if !strings.Contains(account.Body.String(), "alice@example.test") {
		t.Fatal(account.Body.String())
	}
	bound := analyze(firstUser, first.Owner, second.Owner)
	cross := httptest.NewRequest("POST", "https://sja.example.test/api/history", strings.NewReader("{}"))
	cross.Header.Set("Origin", "https://foreign.example.test")
	cross.AddCookie(firstUser)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, cross)
	status(rejected, 403)

	claim := func(token, title, settings string) string {
		suffix := ""
		if settings != "" {
			suffix = `,"settings":` + settings
		}
		return `{"save_token":"` + token + `","title":"` + title + `"` + suffix + `}`
	}
	save := func(body string, client ...*http.Cookie) *httptest.ResponseRecorder {
		return call("POST", "/api/history", body, client...)
	}
	style := `{"mode":"top24","order":"asc","theme":"light"}`
	status(save(claim(first.Token, "Foreign", ""), firstUser, first.Owner), 404)
	status(save(claim(first.SaveToken, "Missing owner", ""), firstUser, second.Owner), 404)
	status(save(claim(bound.SaveToken, "Already owned", ""), secondUser, bound.Owner), 404)
	status(save(claim(first.SaveToken, "Too long"+strings.Repeat("界", 160), ""), firstUser, first.Owner), 400)
	status(save(claim(first.SaveToken, "Invalid style", `{"mode":"0","order":"asc","theme":"light"}`), firstUser, first.Owner), 400)
	status(save(claim(first.SaveToken, "Invalid details", `{"mode":"top12","order":"asc","theme":"light","details":""}`), firstUser, first.Owner), 400)
	record := historyPayload{}
	rec := save(claim(first.SaveToken, "Original", ""), firstUser, first.Owner, second.Owner)
	status(rec, 200)
	decode(rec, &record)
	if record.ID == "" || record.Settings != nil || record.Report.TotalBlockCount != 1 || record.URL != first.Token || record.CategoryLabels["event"].Label != "Events" {
		t.Fatal("incorrect saved report", rec.Body.String())
	}
	path := "/api/history/" + record.ID
	rec = save(claim(first.SaveToken, "Ignored duplicate title", style), firstUser, first.Owner, second.Owner)
	status(rec, 200)
	var duplicate historyPayload
	decode(rec, &duplicate)
	if duplicate.ID != record.ID || duplicate.Title != "Original" || duplicate.Settings == nil || duplicate.Settings.Mode != "top24" {
		t.Fatal("repeat save did not update style on the original report")
	}
	status(save(claim(second.SaveToken, "Second", ""), firstUser, first.Owner, second.Owner), 200)
	status(save(claim(first.SaveToken, "Forbidden", ""), secondUser, first.Owner), 404)
	status(call("GET", path, "", secondUser), 404)
	status(call("DELETE", path, "", secondUser), 404)
	status(call("PATCH", path, `{"settings":`+style+`}`, secondUser), 404)
	status(call("PATCH", path, `{"settings":{"mode":"summary","order":"none","theme":"dark"}}`, firstUser), 200)
	detail := call("GET", path, "", firstUser)
	status(detail, 200)
	if !strings.Contains(detail.Body.String(), `"mode":"summary"`) {
		t.Fatal(detail.Body.String())
	}

	if _, err := db.Pool.Exec(ctx, `INSERT INTO account_history(id,account_id,report_stamp,title,report)
		SELECT gen_random_uuid(),account_id,report_stamp || '-' || g,'Page fixture',report
		FROM account_history CROSS JOIN generate_series(1, 50) g WHERE id=$1`, record.ID); err != nil {
		t.Fatal(err)
	}
	var page struct {
		Items  []historyPayload `json:"items"`
		Cursor string           `json:"next_cursor"`
	}
	rec = call("GET", "/api/history", "", firstUser)
	status(rec, 200)
	decode(rec, &page)
	if len(page.Items) != 50 || page.Cursor == "" {
		t.Fatal("first history page is not bounded")
	}
	rec = call("GET", "/api/history?before="+page.Cursor, "", firstUser)
	status(rec, 200)
	page.Items = nil
	decode(rec, &page)
	if len(page.Items) != 2 {
		t.Fatal("second history page did not return the remaining records")
	}

	status(call("DELETE", path, "", firstUser), 204)
	status(call("GET", path, "", firstUser), 404)
	status(save(claim(first.SaveToken, "Forbidden", ""), secondUser, first.Owner), 404)
	status(save(claim(first.SaveToken, "Re-saved", ""), firstUser, first.Owner), 200)
	status(call("DELETE", "/api/auth/session", "", firstUser), 204)
	status(call("GET", "/api/history", "", firstUser), 401)
}
