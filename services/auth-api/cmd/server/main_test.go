package main

import (
	"testing"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
)

func TestSupportNotificationsUseConfiguredMailer(t *testing.T) {
	for _, tc := range []struct {
		name   string
		optIn  string
		mailer auth.Mailer
		want   bool
	}{
		{"resend opted in", "true", auth.ResendMailer{APIKey: "test"}, true},
		{"smtp opted in", "true", auth.SMTPMailer{Addr: "localhost:25"}, true},
		{"resend opted out", "false", auth.ResendMailer{APIKey: "test"}, false},
		{"log only", "true", auth.LogMailer{}, false},
		{"no mailer", "true", nil, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := supportNotificationsEnabled(tc.optIn, tc.mailer); got != tc.want {
				t.Fatalf("support notifications = %t, want %t", got, tc.want)
			}
		})
	}
}
