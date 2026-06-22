package handler

import (
	"context"
	"net/http"

	"github.com/google/uuid"
)

type contextKey string

const sessionKey contextKey = "session_token"

func SessionMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var token string
		cookie, err := r.Cookie("ember_cart_session")

		if err != nil || cookie.Value == "" {
			// no session need to create new one
			token = uuid.New().String()
			http.SetCookie(w, &http.Cookie{
				Name:     "ember_cart_session",
				Value:    token,
				Path:     "/",
				HttpOnly: true,
				SameSite: http.SameSiteLaxMode,
				MaxAge:   60 * 60 * 24 * 30, // 0 days
			})
		} else {
			token = cookie.Value
		}
		// store in context so handlers can access it
		ctx := context.WithValue(r.Context(), sessionKey, token)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// GetSessionToken returns the session token from the context
func GetSessionToken(ctx context.Context) string {
	// .(string) is the type assertion to get the value from the context
	token, ok := ctx.Value(sessionKey).(string)
	if !ok {
		return ""
	}
	return token
}
