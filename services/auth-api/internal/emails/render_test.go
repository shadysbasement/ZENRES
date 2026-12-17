package emails

import (
	"strings"
	"testing"
)

func TestRenderEscapesContentAndIncludesFooter(t *testing.T) {
	v := View{Title: "Sign in to ZENRES", Greeting: "Hi <script>alert(1)</script>,", Lines: []string{"Use this code."}, Code: "205117", CodeNote: "This code expires in 10 minutes."}
	plain, html, err := Render(v)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Sign in to ZENRES", "\n\n205117\n\n", "ZENRES Technologies LLC", "15442 Ventura Blvd., Ste 201-3158", "Sherman Oaks, California 91403", "support@zenres.in"} {
		if !strings.Contains(plain, want) || !strings.Contains(html, strings.TrimSpace(want)) && want != "\n\n205117\n\n" {
			t.Fatalf("missing %q from rendered email", want)
		}
	}
	if strings.Contains(html, "<script>") || !strings.Contains(html, "&lt;script&gt;") {
		t.Fatalf("unescaped greeting in HTML: %s", html)
	}
	if strings.Contains(html, "href=\"\"") || strings.Contains(html, "SecurityNote") {
		t.Fatalf("optional fields should be absent: %s", html)
	}
}

func TestRenderButtonAndRawURL(t *testing.T) {
	link := "https://www.zenres.in/auth/verify-email?token=abc&purpose=email_verify"
	plain, html, err := Render(View{Title: "Verify your email", ButtonURL: link, ButtonLabel: "Verify email", AfterLines: []string{link}})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(plain, link) != 2 || !strings.Contains(html, "Verify email") || !strings.Contains(html, "&amp;purpose=email_verify") {
		t.Fatalf("button and copyable URL missing: %q %q", plain, html)
	}
}
