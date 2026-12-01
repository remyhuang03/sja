package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/remyhuang03/sja/backend/internal/httpapi"
	"github.com/remyhuang03/sja/backend/internal/mailer"
	"github.com/remyhuang03/sja/backend/internal/store"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server stopped", "error", err)
		os.Exit(1)
	}
}
func run() error {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	dir := os.Getenv("DATA_DIR")
	if dir == "" {
		dir = "./var"
	}
	for _, sub := range []string{"reports", "media"} {
		if err := os.MkdirAll(filepath.Join(dir, sub), 0755); err != nil {
			return err
		}
	}
	if os.Getenv("DATABASE_URL") == "" {
		return errors.New("DATABASE_URL is required")
	}
	startup, stop := context.WithTimeout(ctx, 30*time.Second)
	defer stop()
	db, err := store.Open(startup, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Pool.Close()
	if err = db.Migrate(startup); err != nil {
		return err
	}
	token := os.Getenv("ADMIN_TOKEN")
	if token != "" && len(token) < 32 {
		return errors.New("ADMIN_TOKEN must contain at least 32 characters")
	}
	api := httpapi.New(db, dir, token)
	if api.Accounts, err = loadAccountConfig(); err != nil {
		return err
	}
	go api.RunCleanup(ctx)
	port := os.Getenv("BACKEND_PORT")
	if port == "" {
		port = "8080"
	}
	server := &http.Server{Addr: ":" + port, Handler: api.Handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 120 * time.Second, WriteTimeout: 120 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10}
	done := make(chan error, 1)
	go func() { slog.Info("listening", "port", port); done <- server.ListenAndServe() }()
	select {
	case err = <-done:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		shutdown, c := context.WithTimeout(context.Background(), 20*time.Second)
		defer c()
		return server.Shutdown(shutdown)
	}
}

func loadAccountConfig() (*httpapi.AccountConfig, error) {
	secret := os.Getenv("AUTH_SECRET")
	address, sender := os.Getenv("SMTP_ADDR"), os.Getenv("SMTP_FROM")
	username, password := os.Getenv("SMTP_USERNAME"), os.Getenv("SMTP_PASSWORD")
	if secret == "" && address == "" && sender == "" && username == "" && password == "" {
		return nil, nil
	}
	if len(secret) < 32 {
		return nil, errors.New("AUTH_SECRET must contain at least 32 random characters")
	}
	smtp, err := mailer.NewSMTP(address, sender, os.Getenv("SMTP_SECURITY"), username, password)
	if err != nil {
		return nil, err
	}
	trustProxy := false
	if value := os.Getenv("AUTH_TRUST_PROXY"); value != "" {
		trustProxy, err = strconv.ParseBool(value)
		if err != nil {
			return nil, errors.New("AUTH_TRUST_PROXY must be true or false")
		}
	}
	return &httpapi.AccountConfig{Secret: []byte(secret), Send: smtp.Send, TrustProxy: trustProxy}, nil
}
