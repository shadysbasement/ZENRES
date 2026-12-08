package httpapi

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"unicode"

	"github.com/ProtonMail/gopenpgp/v3/crypto"
	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
	"github.com/shadysbasement/zevra/services/auth-api/internal/emails"
)

func (s *Server) sendView(ctx context.Context, to, subject string, v emails.View, key *crypto.Key) error {
	text, html, err := emails.Render(v)
	if err != nil {
		return err
	}
	return s.Mail.Send(ctx, to, auth.Message{Subject: subject, Text: text, HTML: html}, key)
}

type locationContextKey struct{}

// Client geography is informational, not an authentication signal. The public
// proxy has no shared secret, so even a direct caller may supply these headers.
func clientLocation(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		city := locationPart(r.Header.Get("X-Zenres-Client-City"), true)
		region := locationPart(r.Header.Get("X-Zenres-Client-Region"), false)
		country := locationPart(r.Header.Get("X-Zenres-Client-Country"), false)
		if city != "" && country != "" {
			if name, ok := map[string]string{"IN": "India", "US": "United States", "GB": "United Kingdom", "DE": "Germany", "NL": "Netherlands", "FR": "France", "IT": "Italy", "ES": "Spain", "BE": "Belgium"}[strings.ToUpper(country)]; ok {
				country = name
			}
			if name, ok := map[string]string{"UP": "Uttar Pradesh", "MH": "Maharashtra", "DL": "Delhi", "KA": "Karnataka", "GJ": "Gujarat"}[strings.ToUpper(region)]; ok {
				region = name
			}
			place := city
			if region != "" {
				place += ", " + region
			}
			place += ", " + country
			r = r.WithContext(context.WithValue(r.Context(), locationContextKey{}, place))
		}
		next.ServeHTTP(w, r)
	})
}

func locationPart(raw string, encoded bool) string {
	if encoded {
		decoded, err := url.QueryUnescape(raw)
		if err != nil {
			return ""
		}
		raw = decoded
	}
	var b strings.Builder
	for _, ch := range strings.TrimSpace(raw) {
		if unicode.IsControl(ch) || ch == '<' || ch == '>' {
			continue
		}
		if b.Len()+len(string(ch)) > 80 {
			break
		}
		b.WriteRune(ch)
	}
	return b.String()
}

func locationLine(ctx context.Context) string {
	if place, ok := ctx.Value(locationContextKey{}).(string); ok && place != "" {
		return "A sign-in request was made from " + place + "."
	}
	return ""
}
