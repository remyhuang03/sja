package mailer

import (
	"context"
	"io"
	"mime"
	"net"
	"net/mail"
	"net/textproto"
	"strings"
	"testing"
	"time"
)

func TestLocalSMTPDelivery(t *testing.T) {
	relay, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer relay.Close()
	message := make(chan string, 1)
	go func() {
		tcp, err := relay.Accept()
		if err != nil {
			return
		}
		defer tcp.Close()
		_ = tcp.SetDeadline(time.Now().Add(3 * time.Second))
		conn := textproto.NewConn(tcp)
		_ = conn.PrintfLine("220 relay.example.test ESMTP")
		for {
			line, err := conn.ReadLine()
			if err != nil {
				return
			}
			switch {
			case strings.HasPrefix(line, "EHLO "),
				line == "MAIL FROM:<no-reply@example.test>",
				line == "RCPT TO:<owner@example.test>":
				_ = conn.PrintfLine("250 OK")
			case line == "DATA":
				_ = conn.PrintfLine("354 Enter mail")
				body, err := conn.ReadDotBytes()
				if err != nil {
					return
				}
				message <- string(body)
				_ = conn.PrintfLine("250 Queued")
			case line == "QUIT":
				_ = conn.PrintfLine("221 Bye")
				return
			default:
				_ = conn.PrintfLine("554 Unexpected command")
			}
		}
	}()
	smtp, err := NewSMTP(relay.Addr().String(), "no-reply@example.test", "local", "", "")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := smtp.Send(ctx, "owner@example.test", "登录验证码", "验证码 012345"); err != nil {
		t.Fatal(err)
	}
	select {
	case received := <-message:
		parsed, err := mail.ReadMessage(strings.NewReader(received))
		if err != nil {
			t.Fatal(err)
		}
		subject, err := (&mime.WordDecoder{}).DecodeHeader(parsed.Header.Get("Subject"))
		body, _ := io.ReadAll(parsed.Body)
		if err != nil || subject != "登录验证码" || !strings.Contains(parsed.Header.Get("Message-ID"), "@example.test>") ||
			parsed.Header.Get("Content-Transfer-Encoding") != "quoted-printable" || !strings.Contains(string(body), "012345") {
			t.Fatal("wrong localized message or envelope headers")
		}
	case <-ctx.Done():
		t.Fatal("relay received no message")
	}
}

func TestPlainSMTPRequiresTrustedNetwork(t *testing.T) {
	for _, cfg := range [][2]string{{"relay.example.test:25", ""}, {"203.0.113.1:25", ""}, {"127.0.0.1:25", "credential"}} {
		if _, err := NewSMTP(cfg[0], "no-reply@example.test", "local", cfg[1], cfg[1]); err == nil {
			t.Fatalf("unsafe local relay accepted %s", cfg[0])
		}
	}
}
