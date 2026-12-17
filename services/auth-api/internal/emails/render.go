package emails

import (
	"bytes"
	_ "embed"
	"fmt"
	"html/template"
	"strings"
	"time"
)

// View contains plain text content. The HTML template escapes every field.
type View struct {
	Preheader    string
	Title        string
	Greeting     string
	Lines        []string
	Code         string
	CodeNote     string
	ButtonURL    string
	ButtonLabel  string
	AfterLines   []string
	SecurityNote string
}

type footer struct {
	Year         int
	Company      string
	SupportEmail string
	SiteURL      string
	LogoURL      string
	Address      []string
}

//go:embed layout.html
var layoutHTML string

var layout = template.Must(template.New("email").Parse(layoutHTML))

// Render returns matching plain text and HTML versions of a transactional email.
func Render(v View) (string, string, error) {
	f := footer{
		Year: time.Now().Year(), Company: "ZENRES Technologies LLC", SupportEmail: "support@zenres.in",
		SiteURL: "https://www.zenres.in", LogoURL: "https://www.zenres.in/zenres-logo-512.png",
		Address: []string{"15442 Ventura Blvd., Ste 201-3158", "Sherman Oaks, California 91403", "USA"},
	}
	var text strings.Builder
	write := func(s string) {
		if s != "" {
			if text.Len() > 0 {
				text.WriteString("\n\n")
			}
			text.WriteString(s)
		}
	}
	write(v.Title)
	write(v.Greeting)
	for _, line := range v.Lines {
		write(line)
	}
	write(v.Code)
	write(v.CodeNote)
	if v.ButtonURL != "" {
		write(v.ButtonLabel + ": " + v.ButtonURL)
	}
	for _, line := range v.AfterLines {
		write(line)
	}
	write(v.SecurityNote)
	write(fmt.Sprintf("%s\n%s\n%s\n%s\n%s\n%s", f.Company, strings.Join(f.Address, "\n"), f.SupportEmail, f.SiteURL, "© "+fmt.Sprint(f.Year)+" ZENRES", ""))
	var html bytes.Buffer
	err := layout.Execute(&html, struct {
		View
		Footer footer
	}{View: v, Footer: f})
	return text.String(), html.String(), err
}
