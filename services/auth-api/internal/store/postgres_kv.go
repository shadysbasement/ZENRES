package store

import (
	"context"
	"errors"
	"log/slog"
	"math/rand/v2"
	"time"

	"github.com/jackc/pgx/v5"
)

// PostgresKV is the shared KV for serverless and multi-replica deployments. The in-memory KV
// breaks there: an OAuth start, passkey ceremony or link token stored on one instance is
// missing on the instance that handles the callback. Schema: db/migrations/009_auth_kv.sql.
type PostgresKV struct {
	pg      *Postgres
	timeout time.Duration
}

const authKVSchema = `CREATE TABLE IF NOT EXISTS auth_kv (
    k          TEXT PRIMARY KEY,
    v          BYTEA NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_kv_expires_at ON auth_kv (expires_at);`

// NewPostgresKV makes sure the table exists, so the store works even before 009 is applied by hand.
func NewPostgresKV(ctx context.Context, pg *Postgres) (*PostgresKV, error) {
	if _, err := pg.DB.Exec(ctx, authKVSchema); err != nil {
		return nil, err
	}
	return &PostgresKV{pg: pg, timeout: 5 * time.Second}, nil
}

func (k *PostgresKV) Put(key string, value []byte, ttl time.Duration) {
	ctx, cancel := context.WithTimeout(context.Background(), k.timeout)
	defer cancel()
	_, err := k.pg.DB.Exec(ctx, `INSERT INTO auth_kv (k, v, expires_at) VALUES ($1, $2, $3)
		ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, expires_at = EXCLUDED.expires_at`, key, value, time.Now().Add(ttl))
	if err != nil {
		slog.Error("auth kv put", "err", err)
		return
	}
	// Entries live for minutes; sweep expired rows now and then instead of running a job.
	if rand.IntN(50) == 0 {
		if _, err := k.pg.DB.Exec(ctx, `DELETE FROM auth_kv WHERE expires_at < NOW()`); err != nil {
			slog.Warn("auth kv sweep", "err", err)
		}
	}
}

// Take deletes the row in the same statement that reads it, so a value can be used only once
// even when two instances race for it.
func (k *PostgresKV) Take(key string) ([]byte, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), k.timeout)
	defer cancel()
	var v []byte
	var exp time.Time
	err := k.pg.DB.QueryRow(ctx, `DELETE FROM auth_kv WHERE k = $1 RETURNING v, expires_at`, key).Scan(&v, &exp)
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			slog.Error("auth kv take", "err", err)
		}
		return nil, false
	}
	if time.Now().After(exp) {
		return nil, false
	}
	return v, true
}
