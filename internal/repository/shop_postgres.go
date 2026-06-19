package repository

import (
	"context"
	"fmt"

	"github.com/dineshxd/ember/internal/model"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PostgresShopRepository struct {
	pool *pgxpool.Pool
}

func NewShopPostgresRepository(pool *pgxpool.Pool) *PostgresShopRepository {
	return &PostgresShopRepository{
		pool: pool,
	}
}

func (r *PostgresShopRepository) List(ctx context.Context) ([]model.Shop, error) {

	rows, err := r.pool.Query(ctx, `
        SELECT id, slug, name, city, description, accent_color,
               logo_url, banner_url, website_url, instagram_handle,
               free_shipping_threshold, flat_shipping_rate,
               estimated_delivery_days, created_at
        FROM shops
        WHERE active = true
        ORDER BY name
    `)
	if err != nil {
		return nil, fmt.Errorf("query shops: %w", err)
	}
	defer rows.Close()

	var shops []model.Shop
	for rows.Next() {
		var s model.Shop
		err := rows.Scan(&s.ID, &s.Slug, &s.Name, &s.City, &s.Description, &s.AccentColor,
			&s.LogoURL, &s.BannerURL, &s.WebsiteURL, &s.InstagramHandle,
			&s.FreeShippingThreshold, &s.FlatShippingRate,
			&s.EstimatedDeliveryDays, &s.CreatedAt)
		if err != nil {
			return nil, fmt.Errorf("scan shop: %w", err)
		}
		shops = append(shops, s)
	}
	// rows.Err() catches errors that happened during iteration
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows error: %w", err)
	}
	return shops, nil
}

func (r *PostgresShopRepository) GetBySlug(ctx context.Context, slug string) (*model.Shop, error) {
	// Query return multiple rows and QueryRow is used to scan a single row
	var s model.Shop
	err := r.pool.QueryRow(ctx, `
        SELECT id, slug, name, city, description, accent_color,
               logo_url, banner_url, website_url, instagram_handle,
               free_shipping_threshold, flat_shipping_rate,
               estimated_delivery_days, created_at
        FROM shops
        WHERE slug = $1 AND active = true
    `, slug).Scan(
		&s.ID, &s.Slug, &s.Name, &s.City, &s.Description,
		&s.AccentColor, &s.LogoURL, &s.BannerURL, &s.WebsiteURL,
		&s.InstagramHandle, &s.FreeShippingThreshold,
		&s.FlatShippingRate, &s.EstimatedDeliveryDays, &s.CreatedAt,
	)
	if err != nil {
		return nil, err // caller checks if this is pgx.ErrNoRows
	}
	return &s, nil
}
