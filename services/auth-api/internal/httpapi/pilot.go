package httpapi

import (
	"encoding/hex"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
	"github.com/shadysbasement/zevra/services/auth-api/internal/store"
	"github.com/shadysbasement/zevra/services/internal/platform"
)

type pilotRequestInput struct {
	Name               string `json:"name"`
	WorkEmail          string `json:"work_email"`
	Company            string `json:"company"`
	Role               string `json:"role"`
	Segment            string `json:"segment"`
	PlantLocation      string `json:"plant_location"`
	Message            string `json:"message"`
	Source             string `json:"source"`
	Consent            bool   `json:"consent"`
	ConsentTextVersion string `json:"consent_text_version"`
	Website            string `json:"website"`
}

func (in *pilotRequestInput) normalize() {
	in.Name = strings.TrimSpace(in.Name)
	in.WorkEmail = strings.ToLower(strings.TrimSpace(in.WorkEmail))
	in.Company = strings.TrimSpace(in.Company)
	in.Role = strings.TrimSpace(in.Role)
	in.Segment = strings.TrimSpace(in.Segment)
	in.PlantLocation = strings.TrimSpace(in.PlantLocation)
	in.Message = strings.TrimSpace(in.Message)
	in.Source = strings.TrimSpace(in.Source)
	in.ConsentTextVersion = strings.TrimSpace(in.ConsentTextVersion)
}

func (in pilotRequestInput) valid() bool {
	address, err := mail.ParseAddress(in.WorkEmail)
	return in.Consent && in.ConsentTextVersion == "pilot-consent-1" &&
		within(in.Name, 1, 120) && within(in.Company, 1, 160) &&
		within(in.WorkEmail, 3, 254) && err == nil && address.Address == in.WorkEmail &&
		strings.Contains(strings.SplitN(in.WorkEmail, "@", 2)[1], ".") &&
		within(in.Role, 0, 120) && oneOf(in.Segment, "critical-cooling", "export", "other") &&
		within(in.PlantLocation, 0, 160) && within(in.Message, 0, 4000) &&
		within(in.Source, 1, 120)
}

func within(s string, min, max int) bool { n := utf8.RuneCountInString(s); return n >= min && n <= max }

func (s *Server) createPilotRequest(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if s.PilotRequests == nil {
		platform.Error(w, 503, "pilot_unavailable")
		return
	}
	if s.Limiter == nil || !s.Limiter.Allow("pilot-request:"+platform.ClientIP(r), 5, time.Hour) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	var in pilotRequestInput
	if platform.Decode(r, &in) != nil {
		platform.Error(w, 400, "invalid_input")
		return
	}
	// A filled honeypot gets the same shape as a real success without writing or emailing.
	if in.Website != "" {
		platform.JSON(w, 201, map[string]string{"id": uuid.NewString()})
		return
	}
	in.normalize()
	if !in.valid() {
		platform.Error(w, 400, "invalid_input")
		return
	}
	now := time.Now
	if s.Now != nil {
		now = s.Now
	}
	request := store.PilotRequest{
		ID: uuid.New(), Name: in.Name, WorkEmail: in.WorkEmail, Company: in.Company,
		Role: in.Role, Segment: in.Segment, PlantLocation: in.PlantLocation,
		Message: in.Message, Source: in.Source, ConsentAt: now(),
		ConsentTextVersion: in.ConsentTextVersion,
		IPHash:             hex.EncodeToString(platform.SHA256(platform.ClientIP(r))),
		UserAgent:          truncateRunes(r.UserAgent(), 500),
	}
	if err := s.PilotRequests.CreatePilotRequest(r.Context(), request); err != nil {
		slog.Error("pilot request storage failed", "err", err)
		platform.Error(w, 503, "pilot_unavailable")
		return
	}
	if s.Mail != nil {
		if to := s.Cfg.PilotNotifyEmail; to != "" {
			body := "New pilot request " + request.ID.String() + "\nName: " + in.Name + "\nEmail: " + in.WorkEmail + "\nCompany: " + in.Company + "\nRole: " + in.Role + "\nSegment: " + in.Segment + "\nPlant location: " + in.PlantLocation + "\nSource: " + in.Source + "\nMessage:\n" + in.Message
			if err := s.Mail.Send(r.Context(), to, auth.Message{Subject: "ZENRES pilot request", Text: body}, nil); err != nil {
				slog.Error("pilot notification failed", "err", err)
			}
		}
		if err := s.Mail.Send(r.Context(), in.WorkEmail, auth.Message{Subject: "ZENRES pilot request received", Text: "We got your pilot request. A person will reply within 2 business days.\n\nZENRES"}, nil); err != nil {
			slog.Error("pilot acknowledgment failed", "err", err)
		}
	}
	platform.JSON(w, 201, map[string]string{"id": request.ID.String()})
}

func truncateRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}
