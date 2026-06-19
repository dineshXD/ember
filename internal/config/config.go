package config

import "os"

/*
 *  struct tags (env:"PORT" default:"8000") are decorative. Go struct tags don't do anything by themselves —
 * they're just metadata that a library can read via reflection.
 * Since you're using plain os.Getenv(), no library is reading those tags
 */

type Config struct {
	Port        string `env:"PORT" default:"8080"`
	Env         string `env:"ENV" default:"development"`
	Version     string `env:"VERSION" default:"0.1.0"`
	DatabaseURL string `env:"DATABASE_URL" default:""`
}

func Load() (*Config, error) {

	return &Config{
		Port:        getEnv("PORT", "8080"),
		Env:         getEnv("ENV", "development"),
		Version:     getEnv("VERSION", "0.1.0"),
		DatabaseURL: getEnv("DATABASE_URL", "postgresql://postgres:1234@localhost:5432/ember_dev"),
	}, nil
}
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
