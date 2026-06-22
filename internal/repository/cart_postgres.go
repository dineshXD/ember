package repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PostgresCartRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresCartRepository(pool *pgxpool.Pool) *PostgresCartRepository {
	return &PostgresCartRepository{pool: pool}
}

func (r *PostgresCartRepository) createCart(ctx context.Context, sessionToken string) (string, error) {
	var cartID string
	err := r.pool.QueryRow(ctx, `
		INSERT INTO carts (session_token)
		VALUES ($1)
		RETURNING id
	`, sessionToken).Scan(&cartID)
	if err != nil {
		return "", fmt.Errorf("createCart: %w", err)
	}
	return cartID, nil
}

func (r *PostgresCartRepository) GetOrCreateBySession(ctx context.Context, sessionToken string) (cartID string, err error) {
	err = r.pool.QueryRow(ctx, `
		SELECT id FROM carts WHERE session_token = $1
	`, sessionToken).Scan(&cartID)
	if err != nil {
		if err == pgx.ErrNoRows {
			cartID, err = r.createCart(ctx, sessionToken)
			if err != nil {
				return "", err
			}
			return cartID, nil
		}
		return "", err
	}
	return cartID, nil
}

func (r *PostgresCartRepository) AddItem(ctx context.Context, cartID string, variantID string, quantity int) (string, error) {
	query := `
		INSERT INTO cart_items (cart_id, variant_id, quantity)
		VALUES ($1, $2, $3)
		ON CONFLICT (cart_id, variant_id)
		DO UPDATE SET
			quantity   = cart_items.quantity + EXCLUDED.quantity,
			updated_at = now()
		RETURNING id
	`
	var itemID string
	err := r.pool.QueryRow(ctx, query, cartID, variantID, quantity).Scan(&itemID)
	if err != nil {
		return "", err
	}
	return itemID, nil
}

func (r *PostgresCartRepository) UpdateItemQuantity(ctx context.Context, itemID string, quantity int) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE cart_items
		SET quantity = $1, updated_at = now()
		WHERE id = $2
	`, quantity, itemID)
	return err
}

func (r *PostgresCartRepository) RemoveItem(ctx context.Context, itemID string) error {
	_, err := r.pool.Exec(ctx, `
		DELETE FROM cart_items WHERE id = $1
	`, itemID)
	return err
}

func (r *PostgresCartRepository) GetCartItems(ctx context.Context, cartID string) ([]CartItemRow, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT
			ci.id                    AS item_id,
			ci.variant_id,
			v.size,
			v.grind,
			v.price,
			ci.quantity,
			p.name                   AS product_name,
			p.slug                   AS product_slug,
			s.slug                   AS shop_slug,
			s.name                   AS shop_name,
			s.accent_color,
			s.free_shipping_threshold,
			s.flat_shipping_rate
		FROM cart_items ci
		JOIN variants v  ON v.id = ci.variant_id
		JOIN products p  ON p.id = v.product_id
		JOIN shops    s  ON s.id = p.shop_id
		WHERE ci.cart_id = $1
		ORDER BY ci.created_at ASC
	`, cartID)
	if err != nil {
		return nil, fmt.Errorf("GetCartItems query: %w", err)
	}
	defer rows.Close()

	var items []CartItemRow
	for rows.Next() {
		var row CartItemRow
		err := rows.Scan(
			&row.ItemID,
			&row.VariantID,
			&row.Size,
			&row.Grind,
			&row.Price,
			&row.Quantity,
			&row.ProductName,
			&row.ProductSlug,
			&row.ShopSlug,
			&row.ShopName,
			&row.AccentColor,
			&row.FreeShippingThreshold,
			&row.FlatShippingRate,
		)
		if err != nil {
			return nil, fmt.Errorf("GetCartItems scan: %w", err)
		}
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("GetCartItems rows: %w", err)
	}
	return items, nil
}
