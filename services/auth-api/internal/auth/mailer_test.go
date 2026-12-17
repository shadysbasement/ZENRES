package auth

import (
	"context"
	"encoding/json"
	"io"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net/http"
	"net/mail"
	"strings"
	"testing"

	"github.com/ProtonMail/gopenpgp/v3/crypto"
)

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestSMTPPayloadHasTextAndHTMLAlternatives(t *testing.T) {
	raw, err := smtpPayload("support@zenres.in", "buyer@example.com", Message{Subject: "ZENRES receipt — Growth", Text: "Receipt: ₹249", HTML: "<h1>Receipt: ₹249</h1>"})
	if err != nil {
		t.Fatal(err)
	}
	m, err := mail.ReadMessage(strings.NewReader(string(raw)))
	if err != nil {
		t.Fatal(err)
	}
	media, params, err := mime.ParseMediaType(m.Header.Get("Content-Type"))
	if err != nil || media != "multipart/alternative" {
		t.Fatalf("expected multipart/alternative, got %q: %v", media, err)
	}
	parts := multipart.NewReader(m.Body, params["boundary"])
	for _, want := range []struct{ kind, body string }{{"text/plain", "Receipt: ₹249"}, {"text/html", "<h1>Receipt: ₹249</h1>"}} {
		part, err := parts.NextRawPart()
		if err != nil {
			t.Fatal(err)
		}
		if !strings.HasPrefix(part.Header.Get("Content-Type"), want.kind) || part.Header.Get("Content-Transfer-Encoding") != "quoted-printable" {
			t.Fatalf("wrong part headers: %v", part.Header)
		}
		body, err := io.ReadAll(quotedprintable.NewReader(part))
		if err != nil || string(body) != want.body {
			t.Fatalf("wrong %s body: %q %v", want.kind, body, err)
		}
	}
	if _, err := parts.NextRawPart(); err != io.EOF {
		t.Fatalf("unexpected extra part: %v", err)
	}
}

func TestResendSendsBothFormats(t *testing.T) {
	var got map[string]any
	client := &http.Client{Transport: transportFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != "https://api.resend.com/emails" || r.Header.Get("Authorization") != "Bearer test" {
			t.Fatalf("wrong Resend request: %s %v", r.URL, r.Header)
		}
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Fatal(err)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"id":"sent"}`)), Header: make(http.Header)}, nil
	})}
	err := (ResendMailer{APIKey: "test", From: "ZENRES <support@zenres.in>", Client: client}).Send(context.Background(), "buyer@example.com", Message{Subject: "Welcome", Text: "plain", HTML: "<h1>HTML</h1>"}, nil)
	if err != nil || got["subject"] != "Welcome" || got["text"] != "plain" || got["html"] != "<h1>HTML</h1>" {
		t.Fatalf("Resend payload: %v, %v", got, err)
	}
}

func TestPGPEncryptsTextAndDropsHTML(t *testing.T) {
	private, err := crypto.PGP().KeyGeneration().AddUserId("Test", "test@example.com").New().GenerateKey()
	if err != nil {
		t.Fatal(err)
	}
	pub, err := private.GetPublicKey()
	if err != nil {
		t.Fatal(err)
	}
	key, err := crypto.NewKey(pub)
	if err != nil {
		t.Fatal(err)
	}
	got, err := prepareMessage(Message{Subject: "Private", Text: "secret code 205117", HTML: "<b>secret code 205117</b>"}, key)
	if err != nil || got.HTML != "" || !strings.Contains(got.Text, "BEGIN PGP MESSAGE") || strings.Contains(got.Text, "205117") {
		t.Fatalf("PGP message: %+v, %v", got, err)
	}
}
