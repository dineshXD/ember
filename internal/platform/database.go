package platform

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func NewDatabasePool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, err
	}

	config.MaxConns = 25                      // max open connections
	config.MinConns = 5                       // keep at least 5 alive
	config.MaxConnIdleTime = 30 * time.Minute // close idle connections after 30 minutes
	config.MaxConnLifetime = 1 * time.Hour    // close connections after 1 hour of inactivity

	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("database ping failed: %w", err)

	}
	return pool, nil
}
