package store

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// PilotRequest records an explicitly consented request from the public site.
type PilotRequest struct {
	ID                                                                      uuid.UUID
	Name, WorkEmail, Company, Role, Segment, PlantLocation, Message, Source string
	ConsentAt                                                               time.Time
	ConsentTextVersion, IPHash, UserAgent                                   string
}

type PilotRequests interface {
	CreatePilotRequest(context.Context, PilotRequest) error
}

const pilotRequestsSchema = `CREATE TABLE IF NOT EXISTS pilot_requests (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    name TEXT NOT NULL,
    work_email TEXT NOT NULL,
    company TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    segment TEXT NOT NULL CHECK (segment IN ('critical-cooling', 'export', 'other')),
    plant_location TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL,
    consent_at TIMESTAMPTZ NOT NULL,
    consent_text_version TEXT NOT NULL,
    owner TEXT NOT NULL DEFAULT 'founder',
    status TEXT NOT NULL DEFAULT 'new',
    ip_hash TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT ''
);`

// NewPostgresPilotRequests keeps serverless instances ready even without a migration step.
func NewPostgresPilotRequests(ctx context.Context, pg *Postgres) (PilotRequests, error) {
	if _, err := pg.DB.Exec(ctx, pilotRequestsSchema); err != nil {
		return nil, err
	}
	return pg, nil
}

func (p *Postgres) CreatePilotRequest(ctx context.Context, r PilotRequest) error {
	_, err := p.DB.Exec(ctx, `INSERT INTO pilot_requests
		(id,name,work_email,company,role,segment,plant_location,message,source,consent_at,consent_text_version,ip_hash,user_agent)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
		r.ID, r.Name, r.WorkEmail, r.Company, r.Role, r.Segment, r.PlantLocation, r.Message, r.Source,
		r.ConsentAt, r.ConsentTextVersion, r.IPHash, r.UserAgent)
	return err
}
