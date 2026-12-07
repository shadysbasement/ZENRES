package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/smtp"
	"strings"
	"time"

	"github.com/ProtonMail/gopenpgp/v3/crypto"
)

// Mailer delivers transactional email. If recipientKey is set, the body is PGP-encrypted
// end-to-end (Proton WKD flow) before it leaves the server.
type Mailer interface {
	Send(ctx context.Context, to, subject, body string, recipientKey *crypto.Key) error
}

// HasDelivery reports whether a mailer can reach an inbox rather than only the dev log.
func HasDelivery(m Mailer) bool {
	if m == nil {
		return false
	}
	switch m.(type) {
	case LogMailer, *LogMailer:
		return false
	default:
		return true
	}
}

// LogMailer prints links to the server log — for local development only.
type LogMailer struct{}

func (LogMailer) Send(_ context.Context, to, subject, body string, k *crypto.Key) error {
	slog.Info("mail (dev log)", "to", to, "subject", subject, "pgp_encrypted", k != nil, "body", body)
	return nil
}

// SMTPMailer sends via an authenticated SMTP relay (Postmark/SES/etc.).
type SMTPMailer struct {
	Addr, From, User, Pass string
}

func (m SMTPMailer) Send(_ context.Context, to, subject, body string, k *crypto.Key) error {
	if k != nil {
		enc, err := crypto.PGP().Encryption().Recipient(k).New()
		if err != nil {
			return err
		}
		msg, err := enc.Encrypt([]byte(body))
		if err != nil {
			return err
		}
		if body, err = msg.Armor(); err != nil {
			return err
		}
	}
	host := strings.Split(m.Addr, ":")[0]
	raw := fmt.Sprintf("From: ZENRES <%s>\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n%s", m.From, to, subject, body)
	return smtp.SendMail(m.Addr, smtp.PlainAuth("", m.User, m.Pass, host), m.From, []string{to}, []byte(raw))
}

// ResendMailer sends through the Resend HTTPS API (works from serverless runtimes that block SMTP).
type ResendMailer struct {
	APIKey, From string
	Client       *http.Client
}

func (m ResendMailer) Send(ctx context.Context, to, subject, body string, k *crypto.Key) error {
	if k != nil {
		enc, err := crypto.PGP().Encryption().Recipient(k).New()
		if err != nil {
			return err
		}
		msg, err := enc.Encrypt([]byte(body))
		if err != nil {
			return err
		}
		if body, err = msg.Armor(); err != nil {
			return err
		}
	}
	payload, _ := json.Marshal(map[string]any{"from": m.From, "to": []string{to}, "subject": subject, "text": body})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+m.APIKey)
	req.Header.Set("Content-Type", "application/json")
	c := m.Client
	if c == nil {
		c = &http.Client{Timeout: 10 * time.Second}
	}
	res, err := c.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(res.Body, 512))
		return fmt.Errorf("resend: %s: %s", res.Status, b)
	}
	return nil
}
