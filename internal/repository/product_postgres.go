package repository

import (
	"context"
	"encoding/base64"
	"fmt"
	"strings"

	"github.com/dineshxd/ember/internal/model"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PostgresProductRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresProductRepository(pool *pgxpool.Pool) *PostgresProductRepository {
	return &PostgresProductRepository{pool: pool}
}

// ============================================================
// List — Browse all products with optional filters + cursor pagination
// ============================================================
//
// This is the most complex query in the app so far. Let me walk through
// the logic step by step.
//
// WHAT WE NEED TO DO:
//   1. Build a SQL query with dynamic WHERE conditions (filters are optional)
//   2. JOIN with shops and categories (for nested shop info + category slug)
//   3. Get base_price via a subquery (MIN of variant prices)
//   4. Apply cursor pagination (not OFFSET)
//   5. Use the LIMIT+1 trick to know if there's a next page
//   6. Encode the cursor for the next page
//
// WHY THE $N COUNTER PATTERN:
//   Postgres uses numbered parameters ($1, $2, $3...) not named ones.
//   Since filters are optional, we don't know how many parameters there
//   will be ahead of time. So we maintain a counter (argIndex) and
//   increment it each time we add a parameter.
//
//   Example with roast=light and cursor=Baba:
//     $1 = "light"   (roast filter)
//     $2 = "Baba"    (decoded cursor)
//     $3 = 21        (limit+1)
//
//   Example with no filters, just pagination:
//     $1 = 21        (limit+1)
//
// ============================================================

func (r *PostgresProductRepository) List(ctx context.Context, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error) {
	// -----------------------------------------------------------
	// Step 1: Build the WHERE clause dynamically
	// -----------------------------------------------------------
	// We start with conditions that are ALWAYS true, then add
	// optional ones based on what the user passed in the query string.

	var conditions []string
	var args []interface{}
	argIndex := 1

	// This is always present — we never show inactive products
	conditions = append(conditions, "p.active = true")

	// Each filter check follows the same pattern:
	//   1. Is the filter set? (non-empty string)
	//   2. If yes, add a condition with a numbered parameter ($N)
	//   3. Add the value to the args slice
	//   4. Increment the counter

	if filter.Roast != "" {
		conditions = append(conditions, fmt.Sprintf("p.roast_level = $%d", argIndex))
		args = append(args, filter.Roast)
		argIndex++
	}

	if filter.ShopSlug != "" {
		conditions = append(conditions, fmt.Sprintf("s.slug = $%d", argIndex))
		args = append(args, filter.ShopSlug)
		argIndex++
	}

	if filter.Category != "" {
		conditions = append(conditions, fmt.Sprintf("c.slug = $%d", argIndex))
		args = append(args, filter.Category)
		argIndex++
	}

	// -----------------------------------------------------------
	// Step 2: Decode the cursor (if provided)
	// -----------------------------------------------------------
	// The client sends a base64-encoded cursor. We decode it to get
	// the actual product name that we use in the WHERE clause.
	//
	// Why base64? Because the cursor is an OPAQUE token to the client.
	// They shouldn't know or care that it's a product name. If we change
	// the sort order to created_at later, the cursor format changes but
	// the client code doesn't.

	if filter.Cursor != "" {
		decoded, err := base64.StdEncoding.DecodeString(filter.Cursor)
		if err != nil {
			return nil, model.Pagination{}, fmt.Errorf("invalid cursor: %w", err)
		}
		// "p.name > $N" — fetch products AFTER this name (alphabetically)
		conditions = append(conditions, fmt.Sprintf("p.name > $%d", argIndex))
		args = append(args, string(decoded))
		argIndex++
	}

	// -----------------------------------------------------------
	// Step 3: Assemble the WHERE clause string
	// -----------------------------------------------------------
	// strings.Join turns ["p.active = true", "p.roast_level = $1"]
	// into "p.active = true AND p.roast_level = $1"

	whereClause := "WHERE " + strings.Join(conditions, " AND ")

	// -----------------------------------------------------------
	// Step 4: Add LIMIT (using the +1 trick)
	// -----------------------------------------------------------
	// We fetch limit+1 rows. If we get more than limit, there's a next page.
	// This avoids a separate COUNT(*) query.
	//
	// Why not COUNT(*)? Because COUNT(*) scans the entire result set just
	// to count it. For "are there more rows?" we only need to know if
	// ONE more row exists. Fetching limit+1 is O(limit), COUNT(*) is O(N).

	limit := filter.Limit
	if limit <= 0 {
		limit = 20
	}

	args = append(args, limit+1)
	limitClause := fmt.Sprintf("LIMIT $%d", argIndex)

	// -----------------------------------------------------------
	// Step 5: Build the full query
	// -----------------------------------------------------------
	// The subquery (SELECT MIN(v.price)...) gets the cheapest variant
	// price for each product. This is the "base_price" shown on cards.
	//
	// We use %s for whereClause and limitClause because those are built
	// from our Go code (trusted), not from user input. User input goes
	// through $N parameters (safe from SQL injection).

	query := fmt.Sprintf(`
		SELECT p.id, p.name, p.slug, p.short_description, p.origin, p.roast_level,
		       p.tasting_notes, p.featured, p.created_at,
		       s.slug, s.name, s.accent_color,
		       c.slug,
		       (SELECT MIN(v.price) FROM variants v WHERE v.product_id = p.id AND v.active = true)
		FROM products p
		JOIN shops s ON s.id = p.shop_id
		JOIN categories c ON c.id = p.category_id
		%s
		ORDER BY p.name ASC
		%s
	`, whereClause, limitClause)

	// -----------------------------------------------------------
	// Step 6: Execute the query
	// -----------------------------------------------------------
	// args... spreads the slice into individual arguments.
	// If args = ["light", 21], then Query receives ("...SQL...", "light", 21)

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, model.Pagination{}, fmt.Errorf("query products: %w", err)
	}
	defer rows.Close()

	// -----------------------------------------------------------
	// Step 7: Scan rows into structs
	// -----------------------------------------------------------
	// We scan flat columns from the JOIN and assemble them into
	// the nested struct manually.
	//
	// The scan order MUST match the SELECT column order exactly.
	// p.id → &p.ID, p.name → &p.Name, ..., s.slug → &shopSlug, etc.
	//
	// For the nested ShopSummary, we scan into separate vars first
	// (shopSlug, shopName, accentColor) then assign them to p.Shop.
	// OR we can scan directly into &p.Shop.Slug, &p.Shop.Name, etc.
	// Both work — direct scan is cleaner.

	var products []model.ProductSummary
	for rows.Next() {
		var p model.ProductSummary
		err := rows.Scan(
			&p.ID, &p.Name, &p.Slug, &p.ShortDesc, &p.Origin, &p.RoastLevel,
			&p.TastingNotes, &p.Featured, &p.CreatedAt,
			&p.Shop.Slug, &p.Shop.Name, &p.Shop.AccentColor,
			&p.Category,
			&p.BasePrice,
		)
		if err != nil {
			return nil, model.Pagination{}, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, p)
	}

	if err := rows.Err(); err != nil {
		return nil, model.Pagination{}, fmt.Errorf("iterate products: %w", err)
	}

	// -----------------------------------------------------------
	// Step 8: Build pagination response
	// -----------------------------------------------------------
	// If we got limit+1 rows, there's a next page.
	// The cursor is the NAME of the last product we return (not the extra one).
	//
	// Example: limit=3, we fetched 4 rows (A, B, C, D)
	//   → hasMore = true (4 > 3)
	//   → trim to [A, B, C]
	//   → nextCursor = base64("C")  (the last item we return)
	//   → client sends cursor=base64("C") next request
	//   → next query: WHERE p.name > 'C' LIMIT 4  → gets [D, E, F, G]

	pagination := model.Pagination{}
	hasMore := len(products) > limit
	if hasMore {
		products = products[:limit] // trim the extra row
		lastProduct := products[len(products)-1]
		cursor := base64.StdEncoding.EncodeToString([]byte(lastProduct.Name))
		pagination.NextCursor = &cursor // pointer — because nil means "no next page"
		pagination.HasMore = true
	}

	return products, pagination, nil
}

// ============================================================
// GetBySlug — Full product detail with variants (PDP)
// ============================================================
//
// Two separate queries:
//   Query 1: product + shop + category (one row)
//   Query 2: variants for this product (multiple rows)
//
// Why not one JOIN? If we JOIN products with variants, each variant
// row repeats all product columns. For 3 variants, we'd scan the
// product name 3 times and deduplicate. Two clean queries > one messy JOIN.
//
// ============================================================

func (r *PostgresProductRepository) GetBySlug(ctx context.Context, slug string) (*model.ProductDetail, error) {
	// -----------------------------------------------------------
	// Query 1: Product + Shop + Category
	// -----------------------------------------------------------
	var p model.ProductDetail
	err := r.pool.QueryRow(ctx, `
		SELECT p.id, p.name, p.slug, p.short_description, p.description,
		       p.origin, p.roast_level, p.process, p.altitude,
		       p.tasting_notes, p.featured, p.created_at,
		       s.id, s.slug, s.name, s.city, s.description, s.accent_color,
		       s.logo_url, s.banner_url,
		       s.free_shipping_threshold, s.flat_shipping_rate,
		       s.estimated_delivery_days,
		       c.slug,
		       (SELECT MIN(v.price) FROM variants v WHERE v.product_id = p.id AND v.active = true)
		FROM products p
		JOIN shops s ON s.id = p.shop_id
		JOIN categories c ON c.id = p.category_id
		WHERE p.slug = $1 AND p.active = true
	`, slug).Scan(
		&p.ID, &p.Name, &p.Slug, &p.ShortDesc, &p.Description,
		&p.Origin, &p.RoastLevel, &p.Process, &p.Altitude,
		&p.TastingNotes, &p.Featured, &p.CreatedAt,
		&p.Shop.ID, &p.Shop.Slug, &p.Shop.Name, &p.Shop.City, &p.Shop.Description, &p.Shop.AccentColor,
		&p.Shop.LogoURL, &p.Shop.BannerURL,
		&p.Shop.FreeShippingThreshold, &p.Shop.FlatShippingRate,
		&p.Shop.EstimatedDeliveryDays,
		&p.Category,
		&p.BasePrice,
	)
	// -----------------------------------------------------------
	// CRITICAL: Check error from Query 1 BEFORE running Query 2
	// -----------------------------------------------------------
	// If the product doesn't exist, QueryRow returns pgx.ErrNoRows.
	// We must return that error NOW so the handler can return 404.
	// If we skip this check, Query 2 runs with an empty p.ID and
	// returns no variants — we'd return an empty product instead of 404.
	if err != nil {
		return nil, err
	}

	// -----------------------------------------------------------
	// Query 2: Variants for this product
	// -----------------------------------------------------------
	rows, err := r.pool.Query(ctx, `
		SELECT id, size, grind, price, compare_at_price, stock, sku
		FROM variants
		WHERE product_id = $1 AND active = true
		ORDER BY price ASC
	`, p.ID)
	if err != nil {
		return nil, fmt.Errorf("query variants: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var v model.Variant
		if err := rows.Scan(&v.ID, &v.Size, &v.Grind, &v.Price, &v.CompareAtPrice, &v.Stock, &v.SKU); err != nil {
			return nil, fmt.Errorf("scan variant: %w", err)
		}
		p.Variants = append(p.Variants, v)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate variants: %w", err)
	}

	return &p, nil
}

// ============================================================
// ListByShop — Reuses List() with shop filter pre-set
// ============================================================
//
// Instead of duplicating the query logic, we just set the ShopSlug
// filter and call List(). DRY principle.
//
// ============================================================

func (r *PostgresProductRepository) ListByShop(ctx context.Context, shopSlug string, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error) {
	filter.ShopSlug = shopSlug
	return r.List(ctx, filter)
}
