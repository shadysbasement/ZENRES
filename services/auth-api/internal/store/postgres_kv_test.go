package store

import (
	"context"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestPostgresKVSharedSingleUseAndExpiry(t *testing.T) {
	dsn := os.Getenv("SUPPORT_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set SUPPORT_TEST_DATABASE_URL for disposable PostgreSQL")
	}
	if !strings.Contains(dsn, "test") {
		t.Fatal("refusing non-test database")
	}
	ctx := context.Background()
	// Two pools stand in for two serverless instances.
	a, err := NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer a.DB.Close()
	b, err := NewPostgres(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer b.DB.Close()
	kvA, err := NewPostgresKV(ctx, a)
	if err != nil {
		t.Fatal(err)
	}
	kvB, err := NewPostgresKV(ctx, b)
	if err != nil {
		t.Fatal(err)
	}

	key := "oauth:" + uuid.NewString()
	kvA.Put(key, []byte("state"), time.Minute)
	if v, ok := kvB.Take(key); !ok || string(v) != "state" {
		t.Fatalf("other instance: %q %v", v, ok)
	}
	if _, ok := kvA.Take(key); ok {
		t.Fatal("value was usable twice")
	}

	expired := "oauth:" + uuid.NewString()
	kvA.Put(expired, []byte("old"), -time.Second)
	if _, ok := kvB.Take(expired); ok {
		t.Fatal("expired value returned")
	}

	race := "link:" + uuid.NewString()
	kvA.Put(race, []byte("once"), time.Minute)
	var wg sync.WaitGroup
	var mu sync.Mutex
	wins := 0
	for _, kv := range []*PostgresKV{kvA, kvB, kvA, kvB} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, ok := kv.Take(race); ok {
				mu.Lock()
				wins++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if wins != 1 {
		t.Fatalf("racing takes succeeded %d times, want 1", wins)
	}
}
