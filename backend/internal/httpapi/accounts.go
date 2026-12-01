package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math/big"
	"mime"
	"net"
	"net/http"
	"net/mail"
	"net/netip"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/remyhuang03/sja/backend/internal/localize"
	"github.com/remyhuang03/sja/backend/internal/store"
)

const sessionCookie = "sja_session"
const uploadOwnerCookiePrefix = "sja_upload_owner_"
const accountCookieAge = 30 * 24 * 60 * 60

type AccountConfig struct {
	Secret     []byte
	Send       func(ctx context.Context, recipient, subject, body string) error
	TrustProxy bool
}

var codeSyntax = regexp.MustCompile(`^[0-9]{6}$`)

func (s *Server) registerAccountRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/account", s.accountStatus)
	mux.HandleFunc("POST /api/auth/code", s.accountMutation(s.requestLoginCode))
	mux.HandleFunc("POST /api/auth/session", s.accountMutation(s.createLoginSession))
	mux.HandleFunc("DELETE /api/auth/session", s.accountMutation(s.deleteLoginSession))
	mux.HandleFunc("GET /api/history", s.historyList)
	mux.HandleFunc("POST /api/history", s.accountMutation(s.historySave))
	mux.HandleFunc("GET /api/history/{id}", s.historyRead)
	mux.HandleFunc("PATCH /api/history/{id}", s.accountMutation(s.historyUpdate))
	mux.HandleFunc("DELETE /api/history/{id}", s.accountMutation(s.historyDelete))
}

func (s *Server) accountsAvailable() bool {
	return s.Store != nil && s.Accounts != nil && len(s.Accounts.Secret) >= 32 && s.Accounts.Send != nil
}

func (s *Server) accountMutation(next http.HandlerFunc) http.HandlerFunc {
	var protection http.CrossOriginProtection
	return func(w http.ResponseWriter, r *http.Request) {
		check := r
		if host := s.forwarded(r, "X-Forwarded-Host"); host != "" {
			copy := *r
			copy.Host = host
			check = &copy
		}
		if protection.Check(check) != nil {
			fail(w, http.StatusForbidden, "请求来源无效")
			return
		}
		next(w, r)
	}
}

func (s *Server) forwarded(r *http.Request, header string) string {
	if s.Accounts == nil || !s.Accounts.TrustProxy {
		return ""
	}
	values := r.Header.Values(header)
	if len(values) == 0 {
		return ""
	}
	line := values[len(values)-1]
	return strings.TrimSpace(line[strings.LastIndexByte(line, ',')+1:])
}

func (s *Server) browserIP(r *http.Request) string {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if forwarded := s.forwarded(r, "X-Forwarded-For"); forwarded != "" {
		if ip, err := netip.ParseAddr(forwarded); err == nil {
			host = ip.String()
		}
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		ip = ip.Unmap()
		if ip.Is6() {
			return netip.PrefixFrom(ip, 64).Masked().String()
		}
		return ip.String()
	}
	return host
}

func (s *Server) cookie(r *http.Request, name, value string, maxAge int) *http.Cookie {
	secure := r.TLS != nil || s.forwarded(r, "X-Forwarded-Proto") == "https"
	if secure {
		name = "__Host-" + name
	}
	return &http.Cookie{Name: name, Value: value, Path: "/", HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode, MaxAge: maxAge}
}

func randomToken() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

func tokenDigest(raw string) []byte {
	if len(raw) != base64.RawURLEncoding.EncodedLen(32) {
		return nil
	}
	b, err := base64.RawURLEncoding.Strict().DecodeString(raw)
	if err != nil || len(b) != 32 {
		return nil
	}
	digest := sha256.Sum256(b)
	return digest[:]
}

func (s *Server) cookieDigest(r *http.Request, name string) []byte {
	cookie, err := r.Cookie(s.cookie(r, name, "", 0).Name)
	if err != nil {
		return nil
	}
	return tokenDigest(cookie.Value)
}

func readAccountJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	return readBoundedJSON(w, r, dst, 4096)
}

func readBoundedJSON(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64) bool {
	mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mediaType != "application/json" {
		fail(w, http.StatusUnsupportedMediaType, "需要 JSON 请求")
		return false
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBytes))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil || decoder.Decode(new(any)) != io.EOF {
		fail(w, http.StatusBadRequest, "请求内容无效")
		return false
	}
	return true
}

func normalizedEmail(raw string) string {
	email := strings.ToLower(strings.TrimSpace(raw))
	if len(email) > 254 || strings.ContainsAny(email, "\r\n\t ") {
		return ""
	}
	address, err := mail.ParseAddress(email)
	if err != nil || address.Name != "" || address.Address != email {
		return ""
	}
	_, domain, _ := strings.Cut(email, "@")
	if !strings.Contains(domain, ".") {
		return ""
	}
	return email
}

func (s *Server) authDigest(namespace, value string) []byte {
	mac := hmac.New(sha256.New, s.Accounts.Secret)
	_, _ = io.WriteString(mac, namespace+"\x00"+value)
	return mac.Sum(nil)
}

func (s *Server) accountForRequest(r *http.Request) (store.Account, error) {
	if !s.accountsAvailable() {
		return store.Account{}, pgx.ErrNoRows
	}
	if digest := s.cookieDigest(r, sessionCookie); digest != nil {
		return s.Store.AccountForSession(r.Context(), digest)
	}
	return store.Account{}, pgx.ErrNoRows
}

func (s *Server) accountStatus(w http.ResponseWriter, r *http.Request) {
	var email *string
	account, err := s.accountForRequest(r)
	if err == nil {
		email = &account.Email
	} else if !errors.Is(err, pgx.ErrNoRows) {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"email": email, "available": s.accountsAvailable()})
}

func (s *Server) requestLoginCode(w http.ResponseWriter, r *http.Request) {
	if !s.accountsAvailable() {
		fail(w, http.StatusServiceUnavailable, "邮箱登录尚未配置")
		return
	}
	var input struct{ Email string }
	if !readAccountJSON(w, r, &input) {
		return
	}
	email := normalizedEmail(input.Email)
	if email == "" {
		fail(w, http.StatusBadRequest, "邮箱地址无效")
		return
	}

	ipKey := hex.EncodeToString(s.authDigest("code-ip", s.browserIP(r)))
	allowed, err := s.Store.AuthRate(r.Context(), ipKey, 30)
	if err != nil {
		s.internal(w, err)
		return
	}
	if allowed {
		select {
		case s.mailSlots <- struct{}{}:
			if err := s.issueLoginCode(r, email); err != nil {
				<-s.mailSlots
				s.internal(w, err)
				return
			}
		default:
		}
	}
	writeJSON(w, http.StatusAccepted, map[string]string{"status": "ok"})
}

func (s *Server) issueLoginCode(r *http.Request, email string) error {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return err
	}
	code := fmt.Sprintf("%06d", n.Int64())
	emailKey := hex.EncodeToString(s.authDigest("code-email", email))
	issued, err := s.Store.IssueLoginCode(r.Context(), email, emailKey, s.authDigest("code", email+"\x00"+code))
	if err != nil {
		return err
	}
	if !issued {
		<-s.mailSlots
		return nil
	}
	locale := localize.Locale(r)
	go func() {
		defer func() { <-s.mailSlots }()
		ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
		defer cancel()
		subject := localize.Text(locale, "SJA 登录验证码")
		body := fmt.Sprintf(localize.Text(locale, "你的 SJA 登录验证码为 %s，有效期 10 分钟。如果你没有请求验证码，可以忽略此邮件。"), code)
		if s.Accounts.Send(ctx, email, subject, body) != nil {
			slog.Warn("verification email delivery failed")
		}
	}()
	return nil
}

func (s *Server) createLoginSession(w http.ResponseWriter, r *http.Request) {
	if !s.accountsAvailable() {
		fail(w, http.StatusServiceUnavailable, "邮箱登录尚未配置")
		return
	}
	var input struct{ Email, Code string }
	if !readAccountJSON(w, r, &input) {
		return
	}
	key := hex.EncodeToString(s.authDigest("verify-ip", s.browserIP(r)))
	allowed, err := s.Store.AuthRate(r.Context(), key, 60)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !allowed {
		fail(w, http.StatusTooManyRequests, "登录尝试过多，请稍后重试")
		return
	}
	email := normalizedEmail(input.Email)
	if email == "" || !codeSyntax.MatchString(input.Code) {
		fail(w, http.StatusUnauthorized, "验证码错误或已过期")
		return
	}
	token := randomToken()
	success, err := s.Store.CompleteLogin(r.Context(), email, s.authDigest("code", email+"\x00"+input.Code), tokenDigest(token))
	if err != nil {
		s.internal(w, err)
		return
	}
	if !success {
		fail(w, http.StatusUnauthorized, "验证码错误或已过期")
		return
	}
	http.SetCookie(w, s.cookie(r, sessionCookie, token, accountCookieAge))
	writeJSON(w, http.StatusOK, map[string]string{"email": email})
}

func (s *Server) deleteLoginSession(w http.ResponseWriter, r *http.Request) {
	if s.Store != nil {
		if digest := s.cookieDigest(r, sessionCookie); digest != nil {
			if err := s.Store.DeleteSession(r.Context(), digest); err != nil {
				s.internal(w, err)
				return
			}
		}
	}
	http.SetCookie(w, s.cookie(r, sessionCookie, "", -1))
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}
