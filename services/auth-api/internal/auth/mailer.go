package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net/http"
	"net/mail"
	"net/smtp"
	"net/textproto"
	"strings"
	"time"

	"github.com/ProtonMail/gopenpgp/v3/crypto"
)

type Message struct {
	Subject string
	Text    string
	HTML    string
}

// Mailer delivers transactional email. PGP recipients receive encrypted text only.
type Mailer interface {
	Send(ctx context.Context, to string, m Message, recipientKey *crypto.Key) error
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

func prepareMessage(m Message, k *crypto.Key) (Message, error) {
	if k == nil {
		return m, nil
	}
	enc, err := crypto.PGP().Encryption().Recipient(k).New()
	if err != nil {
		return Message{}, err
	}
	msg, err := enc.Encrypt([]byte(m.Text))
	if err != nil {
		return Message{}, err
	}
	m.Text, err = msg.Armor()
	m.HTML = ""
	return m, err
}

// LogMailer prints links to the server log — for local development only.
type LogMailer struct{}

func (LogMailer) Send(_ context.Context, to string, m Message, k *crypto.Key) error {
	m, err := prepareMessage(m, k)
	if err != nil {
		return err
	}
	slog.Info("mail (dev log)", "to", to, "subject", m.Subject, "pgp_encrypted", k != nil, "text", m.Text, "html", m.HTML)
	return nil
}

// SMTPMailer sends via an authenticated SMTP relay (Postmark/SES/etc.).
type SMTPMailer struct {
	Addr, From, User, Pass string
}

func writeEncoded(w io.Writer, body string) error {
	q := quotedprintable.NewWriter(w)
	if _, err := q.Write([]byte(body)); err != nil {
		return err
	}
	return q.Close()
}

func smtpPayload(from, to string, m Message) ([]byte, error) {
	fromAddr := (&mail.Address{Name: "ZENRES", Address: from}).String()
	toAddr := (&mail.Address{Address: to}).String()
	subject := strings.NewReplacer("\r", " ", "\n", " ").Replace(m.Subject)
	var raw bytes.Buffer
	fmt.Fprintf(&raw, "From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\n", fromAddr, toAddr, mime.QEncoding.Encode("utf-8", subject))
	if m.HTML == "" {
		raw.WriteString("Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n")
		if err := writeEncoded(&raw, m.Text); err != nil {
			return nil, err
		}
		return raw.Bytes(), nil
	}
	parts := multipart.NewWriter(&raw)
	fmt.Fprintf(&raw, "Content-Type: multipart/alternative; boundary=%q\r\n\r\n", parts.Boundary())
	for _, part := range []struct{ kind, body string }{{"text/plain", m.Text}, {"text/html", m.HTML}} {
		h := textproto.MIMEHeader{}
		h.Set("Content-Type", part.kind+"; charset=utf-8")
		h.Set("Content-Transfer-Encoding", "quoted-printable")
		w, err := parts.CreatePart(h)
		if err != nil {
			return nil, err
		}
		if err := writeEncoded(w, part.body); err != nil {
			return nil, err
		}
	}
	if err := parts.Close(); err != nil {
		return nil, err
	}
	return raw.Bytes(), nil
}

func (m SMTPMailer) Send(_ context.Context, to string, msg Message, k *crypto.Key) error {
	msg, err := prepareMessage(msg, k)
	if err != nil {
		return err
	}
	raw, err := smtpPayload(m.From, to, msg)
	if err != nil {
		return err
	}
	host := strings.Split(m.Addr, ":")[0]
	return smtp.SendMail(m.Addr, smtp.PlainAuth("", m.User, m.Pass, host), m.From, []string{to}, raw)
}

// ResendMailer sends through the Resend HTTPS API (works from serverless runtimes that block SMTP).
type ResendMailer struct {
	APIKey, From string
	Client       *http.Client
}

func (m ResendMailer) Send(ctx context.Context, to string, msg Message, k *crypto.Key) error {
	msg, err := prepareMessage(msg, k)
	if err != nil {
		return err
	}
	payload := map[string]any{"from": m.From, "to": []string{to}, "subject": msg.Subject, "text": msg.Text}
	if msg.HTML != "" {
		payload["html"] = msg.HTML
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(body))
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
