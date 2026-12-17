package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/shadysbasement/zevra/services/auth-api/internal/store"
	"github.com/shadysbasement/zevra/services/internal/platform"
)

type pilotCapture struct{ rows []store.PilotRequest }

func (p *pilotCapture) CreatePilotRequest(_ context.Context, row store.PilotRequest) error {
	p.rows = append(p.rows, row)
	return nil
}

func pilotBody() map[string]any {
	return map[string]any{
		"name": "Asha Rao", "work_email": "asha@example.com", "company": "Example Works",
		"segment": "critical-cooling", "consent": true, "consent_text_version": "pilot-consent-1",
		"source": "home-hero", "message": "We want to test a work order handoff.",
	}
}

func pilotPost(t *testing.T, s *Server, body map[string]any) *httptest.ResponseRecorder {
	t.Helper()
	return do(t, s.Routes(), http.MethodPost, "/api/v1/pilot-requests", body, nil, nil)
}

func TestPilotRequestValidationAndStorage(t *testing.T) {
	p := &pilotCapture{}
	s := &Server{PilotRequests: p, Limiter: platform.NewMemLimiter(), Now: func() time.Time { return time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC) }}
	w := pilotPost(t, s, pilotBody())
	if w.Code != 201 {
		t.Fatalf("status %d: %s", w.Code, w.Body.String())
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if _, err := uuid.Parse(out.ID); err != nil {
		t.Fatalf("invalid ID: %q", out.ID)
	}
	if len(p.rows) != 1 || p.rows[0].Source != "home-hero" || p.rows[0].Segment != "critical-cooling" ||
		p.rows[0].ConsentTextVersion != "pilot-consent-1" || p.rows[0].IPHash == "" || p.rows[0].ConsentAt.IsZero() {
		t.Fatalf("stored row: %+v", p.rows)
	}
	for name, change := range map[string]func(map[string]any){
		"missing name":    func(b map[string]any) { b["name"] = "" },
		"bad email":       func(b map[string]any) { b["work_email"] = "not-an-email" },
		"missing company": func(b map[string]any) { b["company"] = "" },
		"bad segment":     func(b map[string]any) { b["segment"] = "anything" },
		"no consent":      func(b map[string]any) { b["consent"] = false },
		"long message":    func(b map[string]any) { b["message"] = strings.Repeat("x", 4001) },
	} {
		t.Run(name, func(t *testing.T) {
			b := pilotBody()
			change(b)
			if got := pilotPost(t, &Server{PilotRequests: p, Limiter: platform.NewMemLimiter()}, b); got.Code != 400 {
				t.Fatalf("status %d: %s", got.Code, got.Body.String())
			}
		})
	}
	if len(p.rows) != 1 {
		t.Fatalf("invalid submissions stored: %d", len(p.rows))
	}
}

func TestPilotHoneypotAndUnavailable(t *testing.T) {
	p := &pilotCapture{}
	s := &Server{PilotRequests: p, Limiter: platform.NewMemLimiter()}
	b := pilotBody()
	b["website"] = "https://spam.example"
	w := pilotPost(t, s, b)
	if w.Code != 201 || len(p.rows) != 0 {
		t.Fatalf("honeypot status %d, rows %d", w.Code, len(p.rows))
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil || out.ID == "" {
		t.Fatalf("honeypot shape: %s", w.Body.String())
	}
	if w := pilotPost(t, &Server{Limiter: platform.NewMemLimiter()}, pilotBody()); w.Code != 503 {
		t.Fatalf("unavailable status %d", w.Code)
	}
}

func TestPilotPostgresStorage(t *testing.T) {
	dsn := os.Getenv("SUPPORT_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set SUPPORT_TEST_DATABASE_URL for disposable PostgreSQL")
	}
	if !strings.Contains(dsn, "test") {
		t.Fatal("refusing non-test database")
	}
	ctx := context.Background()
	pg, err := store.NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pg.DB.Close()
	pilot, err := store.NewPostgresPilotRequests(ctx, pg)
	if err != nil {
		t.Fatal(err)
	}
	id := uuid.New()
	row := store.PilotRequest{ID: id, Name: "Asha Rao", WorkEmail: "asha@example.com", Company: "Example Works", Segment: "export", Source: "test", ConsentAt: time.Now(), ConsentTextVersion: "pilot-consent-1"}
	if err := pilot.CreatePilotRequest(ctx, row); err != nil {
		t.Fatal(err)
	}
	var gotSource, gotOwner, gotStatus string
	if err := pg.DB.QueryRow(ctx, `SELECT source,owner,status FROM pilot_requests WHERE id=$1`, id).Scan(&gotSource, &gotOwner, &gotStatus); err != nil {
		t.Fatal(err)
	}
	if gotSource != "test" || gotOwner != "founder" || gotStatus != "new" {
		t.Fatalf("source=%s owner=%s status=%s", gotSource, gotOwner, gotStatus)
	}
	if _, err := pg.DB.Exec(ctx, `DELETE FROM pilot_requests WHERE id=$1`, id); err != nil {
		t.Fatal(err)
	}
}
