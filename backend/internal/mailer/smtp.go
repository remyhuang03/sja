package mailer

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/netip"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

type SMTP struct {
	addr, host, from, security, username, password string
}

func NewSMTP(address, from, security, username, password string) (*SMTP, error) {
	host, port, err := net.SplitHostPort(address)
	n, portErr := strconv.Atoi(port)
	if err != nil || host == "" || portErr != nil || n < 1 || n > 65535 {
		return nil, errors.New("SMTP_ADDR must be a host and numeric port")
	}
	sender, err := mail.ParseAddress(from)
	if err != nil || sender.Address != from {
		return nil, errors.New("SMTP_FROM must be a bare email address")
	}
	if (username == "") != (password == "") {
		return nil, errors.New("SMTP_USERNAME and SMTP_PASSWORD must be set together")
	}
	if security == "" {
		security = "starttls"
	}
	switch security {
	case "starttls", "tls":
	case "local":
		ip, err := netip.ParseAddr(host)
		if err != nil || (!ip.IsPrivate() && !ip.IsLoopback()) || username != "" {
			return nil, errors.New("SMTP_SECURITY=local requires a private or loopback IP and no credentials")
		}
	default:
		return nil, errors.New("SMTP_SECURITY must be starttls, tls, or local")
	}
	return &SMTP{addr: address, host: host, from: from, security: security, username: username, password: password}, nil
}

func (m *SMTP) Send(ctx context.Context, recipient, subject, body string) error {
	dialer := net.Dialer{Timeout: 10 * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", m.addr)
	if err != nil {
		return err
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	if err := conn.SetDeadline(time.Now().Add(12 * time.Second)); err != nil {
		return err
	}

	tlsCfg := &tls.Config{ServerName: m.host, MinVersion: tls.VersionTLS12}
	var transport net.Conn = conn
	if m.security == "tls" {
		secure := tls.Client(conn, tlsCfg)
		if err := secure.HandshakeContext(ctx); err != nil {
			return err
		}
		transport = secure
	}
	client, err := smtp.NewClient(transport, m.host)
	if err != nil {
		return err
	}
	defer client.Close()
	if m.security == "starttls" {
		if err := client.StartTLS(tlsCfg); err != nil {
			return err
		}
	}
	if m.username != "" {
		if err := client.Auth(smtp.PlainAuth("", m.username, m.password, m.host)); err != nil {
			return err
		}
	}
	if err := client.Mail(m.from); err != nil {
		return err
	}
	if err := client.Rcpt(recipient); err != nil {
		return err
	}
	out, err := client.Data()
	if err != nil {
		return err
	}
	domain := m.from[strings.LastIndexByte(m.from, '@')+1:]
	_, err = fmt.Fprintf(out, "From: %s\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\nMessage-ID: <%s@%s>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n",
		(&mail.Address{Name: "SJA", Address: m.from}).String(), (&mail.Address{Address: recipient}).String(), mime.QEncoding.Encode("utf-8", subject), time.Now().Format(time.RFC1123Z), rand.Text(), domain)
	if err != nil {
		return err
	}
	encoded := quotedprintable.NewWriter(out)
	if _, err := io.WriteString(encoded, body+"\r\n"); err != nil {
		return err
	}
	if err := encoded.Close(); err != nil {
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	_ = client.Quit()
	return nil
}
