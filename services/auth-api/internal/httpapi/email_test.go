package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestClientLocationIsDecodedAndSanitized(t *testing.T) {
	var line string
	h := clientLocation(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { line = locationLine(r.Context()) }))
	r := httptest.NewRequest("POST", "/api/v1/auth/login", nil)
	r.Header.Set("X-Zenres-Client-City", "Greater%20Noida%3Cscript%3E")
	r.Header.Set("X-Zenres-Client-Region", "UP")
	r.Header.Set("X-Zenres-Client-Country", "IN")
	h.ServeHTTP(httptest.NewRecorder(), r)
	if line != "A sign-in request was made from Greater Noidascript, Uttar Pradesh, India." {
		t.Fatalf("unexpected location line: %q", line)
	}
	r.Header.Del("X-Zenres-Client-Country")
	h.ServeHTTP(httptest.NewRecorder(), r)
	if line != "" {
		t.Fatalf("incomplete location should be omitted: %q", line)
	}
	if locationPart("%zz", true) != "" || len(locationPart(strings.Repeat("A", 200), false)) > 80 || locationLine(context.Background()) != "" {
		t.Fatal("invalid or long location was not filtered")
	}
}
