# Task 4: Products API — List, Detail, Shop Storefront + Cursor Pagination

> **Assigned to**: Dinesh  
> **Status**: 🟡 Assigned  
> **Estimated time**: 3–3.5 hours (biggest task so far)  
> **Depends on**: Task 3 (merged ✅)

---

## What you're building

Four endpoints:

```
GET /api/v1/products              → Browse all products (cross-shop, paginated, filterable)
GET /api/v1/products/{slug}       → Product detail page (PDP) with variants
GET /api/v1/shops/{slug}/products → Browse a specific shop's products
GET /api/v1/shops/{slug}          → UPDATE: include product count
```

By the end:

```bash
# Browse all — paginated, 2 per page
$ curl "localhost:8080/api/v1/products?limit=2"
{
  "data": [
    {"name": "Antigua", "shop": {"name": "Kettle & Stone"}, "base_price": 62000, ...},
    {"name": "Baba Budangiri", "shop": {"name": "Highland Estate"}, ...}
  ],
  "pagination": {
    "next_cursor": "YmFiYS1idWRhbmdpcmk=",
    "has_more": true
  }
}

# Next page
$ curl "localhost:8080/api/v1/products?limit=2&cursor=YmFiYS1idWRhbmdpcmk="

# Filter by roast level
$ curl "localhost:8080/api/v1/products?roast=light"

# Filter by shop
$ curl "localhost:8080/api/v1/products?shop=kettle"

# Product detail with variants
$ curl "localhost:8080/api/v1/products/yirgacheffe"
{
  "name": "Yirgacheffe",
  "shop": {"slug": "kettle", "name": "Kettle & Stone", ...},
  "variants": [
    {"size": "250g", "grind": "Whole bean", "price": 65000, "stock": 50},
    {"size": "500g", ...},
    {"size": "1kg", ...}
  ],
  ...
}

# Shop storefront
$ curl "localhost:8080/api/v1/shops/kettle/products"
```

---

## Why this task is harder than Task 3

Task 3 was one table, two simple queries. Task 4 introduces:

1. **JOINs** — products belong to shops AND categories. You need data from multiple tables in one query.
2. **Nested JSON** — the product response includes `"shop": {...}` as a nested object, not a flat `shop_id`.
3. **One-to-many loading** — product detail needs variants (1 product → N variants).
4. **Cursor pagination** — not offset-based.
5. **Dynamic filtering** — optional query params that modify the SQL WHERE clause.
6. **Two models** — `ProductSummary` (for lists) vs `ProductDetail` (for PDP).

This is where the CRUD starts to feel like real engineering.

---

## New Concept: Cursor-Based Pagination (Why Not OFFSET?)

### The offset problem

```sql
-- Page 1
SELECT * FROM products ORDER BY name LIMIT 20 OFFSET 0;
-- Page 2
SELECT * FROM products ORDER BY name LIMIT 20 OFFSET 20;
-- Page 50
SELECT * FROM products ORDER BY name LIMIT 20 OFFSET 980;
```

Looks simple. But offset has two problems:

**Problem 1: Performance.** `OFFSET 980` means Postgres reads and discards 980 rows before returning 20. On page 100 of a million-product catalog, the database does work proportional to `OFFSET` — it gets slower as you paginate deeper. Shopify, Stripe, and GitHub all hit this wall and switched to cursors.

**Problem 2: Consistency.** Between fetching page 1 and page 2, a new product is inserted. With offset, page 2 might show a product that was already on page 1 (shifted down), or skip one entirely. The pages "drift."

### The cursor solution

Instead of "give me rows 20-40", you say "give me the next 20 rows after THIS specific row."

```sql
-- Page 1 (no cursor — start from the beginning)
SELECT * FROM products WHERE active = true
ORDER BY name ASC
LIMIT 21;  -- fetch limit+1 to check if there's a next page

-- If we got 21 rows, there's a next page. 
-- The cursor is the last row's sort key (its name).
-- Return 20 rows to the client, set next_cursor = name of row 20.

-- Page 2 (cursor = "Baba Budangiri")
SELECT * FROM products WHERE active = true
  AND name > 'Baba Budangiri'   -- start AFTER the cursor
ORDER BY name ASC
LIMIT 21;
```

**Why this is fast:** Postgres uses the index on `name` to jump directly to "Baba Budangiri" and read the next 21 rows. No skipping. O(limit), not O(offset+limit).

**Why this is consistent:** New inserts don't affect the cursor position. If a product is inserted before "Baba Budangiri", it appears on page 1 (where it belongs), but page 2's cursor is stable.

### The cursor encoding

The client shouldn't know the cursor is a product name. It's an opaque token. We base64-encode it:

```go
import "encoding/base64"

// Encode: product name → cursor string
cursor := base64.StdEncoding.EncodeToString([]byte(lastProduct.Name))
// "Baba Budangiri" → "QmFiYSBCdWRhbmdpcmk="

// Decode: cursor string → product name
decoded, err := base64.StdEncoding.DecodeString(cursor)
// "QmFiYSBCdWRhbmdpcmk=" → "Baba Budangiri"
```

Why opaque? Because we might change the sort key later (from `name` to `created_at` or a score). If the client treats the cursor as meaningful data, they'd break. Opaque cursors = our internal detail.

### The "limit + 1" trick

```go
// Fetch limit+1 rows
rows := query("... LIMIT $1", limit+1)

// If we got more than limit rows, there's a next page
hasMore := len(rows) > limit
if hasMore {
    rows = rows[:limit]  // trim to requested limit
}
```

This avoids a separate `COUNT(*)` query to check if there are more pages. One query does everything.

---

## New Concept: JOINs in Go — Scanning Multiple Tables

When you query products, you need the shop's name and slug (for the `"shop": {...}` nested object). That's a JOIN:

```sql
SELECT p.id, p.name, p.slug, p.origin, p.roast_level, p.tasting_notes,
       p.featured, p.created_at,
       s.slug AS shop_slug, s.name AS shop_name, s.accent_color,
       c.slug AS category_slug
FROM products p
JOIN shops s ON s.id = p.shop_id
JOIN categories c ON c.id = p.category_id
WHERE p.active = true
ORDER BY p.name ASC
```

In Go, you scan ALL columns (from all tables) into a flat row. Then you assemble the nested structs:

```go
var p model.ProductSummary
var shopSlug, shopName, accentColor, categorySlug string

err := rows.Scan(
    &p.ID, &p.Name, &p.Slug, &p.Origin, &p.RoastLevel, &p.TastingNotes,
    &p.Featured, &p.CreatedAt,
    &shopSlug, &shopName, &accentColor,
    &categorySlug,
)

// Assemble the nested object
p.Shop = model.ShopSummary{Slug: shopSlug, Name: shopName, AccentColor: accentColor}
p.Category = categorySlug
```

### Why a `ShopSummary` not the full `Shop`?

In the product list, you don't need the shop's `free_shipping_threshold`, `contact_email`, etc. You need slug, name, and accent color (for the card UI). So we create a smaller struct:

```go
type ShopSummary struct {
    Slug        string `json:"slug"`
    Name        string `json:"name"`
    AccentColor string `json:"accent_color"`
}
```

This is what the API spec calls "nested shop" in `ProductSummary`. Don't fetch 20 columns when you need 3.

---

## New Concept: Scanning `TEXT[]` (Postgres Arrays) with pgx

Your `tasting_notes` column is `TEXT[]`. In `pgx`, you scan it directly into a Go slice:

```go
var p model.ProductSummary
// tasting_notes TEXT[] scans into []string natively with pgx
err := rows.Scan(
    // ... other fields ...
    &p.TastingNotes,  // Go type: []string — pgx handles the conversion
)
```

This just works with `pgx` because it has native Postgres type support. With `database/sql`, you'd need to import `github.com/lib/pq` and use `pq.Array(&p.TastingNotes)`. This is one of the reasons we chose `pgx`.

---

## New Concept: Dynamic WHERE Clauses (Filtering)

The `GET /products` endpoint accepts optional query params: `?roast=light&shop=kettle&category=single-origin`. You need to build the WHERE clause dynamically.

**❌ Bad approach: string concatenation**

```go
query := "SELECT ... FROM products WHERE active = true"
if roast != "" {
    query += " AND roast_level = '" + roast + "'"  // SQL INJECTION!
}
```

**✅ Good approach: parameter builder**

```go
// Build WHERE clause with numbered parameters
var conditions []string
var args []interface{}
argIndex := 1

conditions = append(conditions, "p.active = true")

if roast != "" {
    conditions = append(conditions, fmt.Sprintf("p.roast_level = $%d", argIndex))
    args = append(args, roast)
    argIndex++
}

if shopSlug != "" {
    conditions = append(conditions, fmt.Sprintf("s.slug = $%d", argIndex))
    args = append(args, shopSlug)
    argIndex++
}

if category != "" {
    conditions = append(conditions, fmt.Sprintf("c.slug = $%d", argIndex))
    args = append(args, category)
    argIndex++
}

// Add cursor condition
if cursor != "" {
    conditions = append(conditions, fmt.Sprintf("p.name > $%d", argIndex))
    args = append(args, cursor)
    argIndex++
}

whereClause := "WHERE " + strings.Join(conditions, " AND ")

// Add LIMIT
args = append(args, limit+1)
limitClause := fmt.Sprintf("LIMIT $%d", argIndex)

query := fmt.Sprintf(`
    SELECT ... FROM products p
    JOIN shops s ON s.id = p.shop_id
    JOIN categories c ON c.id = p.category_id
    %s
    ORDER BY p.name ASC
    %s
`, whereClause, limitClause)

rows, err := r.pool.Query(ctx, query, args...)
```

This pattern is ugly but safe. Every user input goes through `$N` parameters. The SQL structure is built from trusted strings (your Go code), not user input.

In Task 12 (search engine), we'll build a proper query builder. For now, this inline builder is fine for 3-4 filters.

---

## Directory structure for this task

```
internal/
├── model/
│   ├── shop.go            ← existing
│   └── product.go         ← NEW
├── repository/
│   ├── shop.go            ← existing interface
│   ├── shop_postgres.go   ← existing implementation
│   ├── product.go         ← NEW — interface
│   └── product_postgres.go← NEW — implementation
└── handler/
    ├── shop.go            ← existing (add storefront route)
    ├── product.go         ← NEW
    └── response.go        ← existing
```

---

## Part A: Models — `internal/model/product.go`

You need two product models:

```go
package model

import "time"

// ProductSummary — compact version for list/grid views
type ProductSummary struct {
    ID            string      `json:"id"`
    Name          string      `json:"name"`
    Slug          string      `json:"slug"`
    ShortDesc     string      `json:"short_description,omitempty"`
    Origin        string      `json:"origin"`
    RoastLevel    string      `json:"roast_level"`
    Category      string      `json:"category"`
    BasePrice     int         `json:"base_price"`
    TastingNotes  []string    `json:"tasting_notes"`
    Featured      bool        `json:"featured"`
    Shop          ShopSummary `json:"shop"`
    CreatedAt     time.Time   `json:"created_at"`
}

// ShopSummary — minimal shop info nested in product responses
type ShopSummary struct {
    Slug        string `json:"slug"`
    Name        string `json:"name"`
    AccentColor string `json:"accent_color"`
}

// ProductDetail — full version for PDP
type ProductDetail struct {
    ProductSummary                         // embed the summary fields
    Description    string     `json:"description"`
    Process        string     `json:"process"`
    Altitude       string     `json:"altitude"`
    Variants       []Variant  `json:"variants"`
    Shop           Shop       `json:"shop"`     // full shop on PDP, not summary
}

// Variant — a specific size/grind/price combination
type Variant struct {
    ID             string `json:"id"`
    Size           string `json:"size"`
    Grind          string `json:"grind"`
    Price          int    `json:"price"`
    CompareAtPrice *int   `json:"compare_at_price,omitempty"` // pointer — null in JSON when nil
    Stock          int    `json:"stock"`
    SKU            string `json:"sku"`
}

// Pagination — cursor-based pagination metadata
type Pagination struct {
    NextCursor *string `json:"next_cursor"` // nil = no more pages
    HasMore    bool    `json:"has_more"`
}
```

### New Concept: Struct Embedding

```go
type ProductDetail struct {
    ProductSummary    // ← this embeds ALL fields from ProductSummary
    Description string
    Variants    []Variant
}
```

Embedding is Go's version of inheritance (sort of). `ProductDetail` gets all of `ProductSummary`'s fields AND methods. The JSON output includes all fields flattened — there's no `"product_summary": {...}` wrapper.

BUT there's a gotcha: `ProductSummary` has `Shop ShopSummary` and `ProductDetail` has `Shop Shop`. When both have a field with the same name, the outer one wins. This is called **shadowing** and it's what we want — the PDP shows full shop info.

### New Concept: Pointer for nullable JSON

```go
CompareAtPrice *int `json:"compare_at_price,omitempty"`
```

A regular `int` can't be null in Go — its zero value is `0`. But in our API, `compare_at_price` should be **absent from JSON** when there's no sale (not `0`, which would mean "free").

A `*int` (pointer to int) can be `nil`. Combined with `omitempty`, a nil pointer is omitted from JSON entirely. When there IS a sale, you set it to `&price` (address of the value).

```go
// No sale:
variant.CompareAtPrice = nil
// JSON: {"price": 65000}  ← compare_at_price not present

// On sale:
oldPrice := 75000
variant.CompareAtPrice = &oldPrice
// JSON: {"price": 65000, "compare_at_price": 75000}
```

---

## Part B: Repository — `internal/repository/product.go`

### Interface

```go
type ProductRepository interface {
    List(ctx context.Context, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error)
    GetBySlug(ctx context.Context, slug string) (*model.ProductDetail, error)
    ListByShop(ctx context.Context, shopSlug string, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error)
}

// ProductFilter holds the optional query parameters
type ProductFilter struct {
    Category string
    Roast    string
    ShopSlug string  // used in cross-shop browse, not in ListByShop
    Cursor   string
    Limit    int
}
```

### Implementation in `product_postgres.go`

**`List` method:** This is the most complex query so far. You need to:
1. Build the dynamic WHERE clause with filters
2. JOIN shops and categories
3. Get the `base_price` (minimum variant price for this product) — this requires a **subquery** or a LEFT JOIN with aggregation
4. Apply cursor pagination
5. Return products + pagination metadata

For `base_price`, the simplest approach is a **correlated subquery**:

```sql
SELECT p.id, p.name, p.slug, p.short_description, p.origin, p.roast_level,
       p.tasting_notes, p.featured, p.created_at,
       s.slug AS shop_slug, s.name AS shop_name, s.accent_color,
       c.slug AS category_slug,
       (SELECT MIN(v.price) FROM variants v WHERE v.product_id = p.id AND v.active = true) AS base_price
FROM products p
JOIN shops s ON s.id = p.shop_id
JOIN categories c ON c.id = p.category_id
WHERE p.active = true
  -- dynamic filters here
ORDER BY p.name ASC
LIMIT $N
```

The subquery `(SELECT MIN(v.price) ...)` runs for each product row. For 20 products, that's 20 subqueries — but Postgres optimizes this heavily with the index on `variants(product_id)`. For our scale (30 variants total), it's instant.

**`GetBySlug` method:** Two queries:
1. Get the product + full shop info
2. Get the product's variants

```go
func (r *PostgresProductRepository) GetBySlug(ctx context.Context, slug string) (*model.ProductDetail, error) {
    // Query 1: product + shop + category
    var p model.ProductDetail
    err := r.pool.QueryRow(ctx, `
        SELECT p.id, p.name, p.slug, p.short_description, p.description,
               p.origin, p.roast_level, p.process, p.altitude,
               p.tasting_notes, p.featured, p.created_at,
               s.id, s.slug, s.name, s.city, s.description, s.accent_color,
               s.logo_url, s.banner_url,
               s.free_shipping_threshold, s.flat_shipping_rate,
               s.estimated_delivery_days,
               c.slug
        FROM products p
        JOIN shops s ON s.id = p.shop_id
        JOIN categories c ON c.id = p.category_id
        WHERE p.slug = $1 AND p.active = true
    `, slug).Scan(/* all the fields */)
    
    // Query 2: variants for this product
    rows, err := r.pool.Query(ctx, `
        SELECT id, size, grind, price, compare_at_price, stock, sku
        FROM variants
        WHERE product_id = $1 AND active = true
        ORDER BY price ASC
    `, p.ID)
    // scan rows into p.Variants
    
    return &p, nil
}
```

**Why two queries instead of one JOIN?** You could JOIN products with variants, but then each variant row repeats all the product columns. For a product with 3 variants, you'd scan the product name 3 times and deduplicate. Two clean queries are simpler than one messy JOIN with deduplication.

This is a real trade-off: 1 query with dedup vs 2 simple queries. At our scale, 2 queries is the clear winner. At Uber's scale with millions of requests, they'd use 1 query to reduce round trips. Know the trade-off, make the right call for the context.

---

## Part C: Handler — `internal/handler/product.go`

```go
type ProductHandler struct {
    repo repository.ProductRepository
}

func NewProductHandler(repo repository.ProductRepository) *ProductHandler {
    return &ProductHandler{repo: repo}
}
```

### New Concept: Parsing Query Parameters

```go
func (h *ProductHandler) List(w http.ResponseWriter, r *http.Request) {
    // Parse query params
    filter := repository.ProductFilter{
        Category: r.URL.Query().Get("category"),
        Roast:    r.URL.Query().Get("roast"),
        ShopSlug: r.URL.Query().Get("shop"),
        Cursor:   r.URL.Query().Get("cursor"),
    }
    
    // Parse limit with default
    limit := 20
    if l := r.URL.Query().Get("limit"); l != "" {
        parsed, err := strconv.Atoi(l)
        if err == nil && parsed > 0 && parsed <= 50 {
            limit = parsed
        }
    }
    filter.Limit = limit
    
    products, pagination, err := h.repo.List(r.Context(), filter)
    // ... error handling ...
    
    writeJSON(w, http.StatusOK, map[string]interface{}{
        "data":       products,
        "pagination": pagination,
    })
}
```

`r.URL.Query()` returns a `url.Values` map. `.Get("key")` returns the value or empty string if not present. No frameworks needed — this is standard library.

### Limit validation

Always validate and clamp user input:
```go
if parsed > 0 && parsed <= 50 {
    limit = parsed
}
```

Without the max check, someone sends `?limit=1000000` and your database returns the entire catalog in one response.

---

## Part D: Wire it up in `main.go`

```go
productRepo := repository.NewPostgresProductRepository(pool)
productHandler := handler.NewProductHandler(productRepo)

r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", shopHandler.List)
    r.Get("/shops/{slug}", shopHandler.GetBySlug)
    r.Get("/shops/{slug}/products", productHandler.ListByShop)  // NEW
    
    r.Get("/products", productHandler.List)                      // NEW
    r.Get("/products/{slug}", productHandler.GetBySlug)          // NEW
})
```

### Route ordering note

chi matches routes in the order they're defined. `/shops/{slug}` and `/shops/{slug}/products` both start with `/shops/{slug}`. chi handles this correctly because `/products` is a literal suffix, not a param. But it's good to be aware of — in some routers, order matters.

---

## Part E: Scanning nullable columns (`compare_at_price`)

`compare_at_price` is `INT` nullable in Postgres. In Go, you need a `*int` to distinguish null from 0:

```go
var compareAtPrice *int  // nil if NULL in database

err := rows.Scan(
    // ... other fields ...
    &compareAtPrice,  // pgx handles NULL → nil conversion
)

variant.CompareAtPrice = compareAtPrice
```

`pgx` natively handles `NULL → nil` for pointer types. No special scanner needed.

---

## Your checklist

- [ ] Create `internal/model/product.go` with:
  - `ProductSummary` struct (with embedded `ShopSummary`)
  - `ProductDetail` struct (embeds `ProductSummary`, adds variants)
  - `Variant` struct (with `*int` for compare_at_price)
  - `ShopSummary` struct
  - `Pagination` struct
- [ ] Create `internal/repository/product.go` with `ProductRepository` interface and `ProductFilter` struct
- [ ] Create `internal/repository/product_postgres.go` with:
  - `List()` — JOIN query with dynamic filters + cursor pagination
  - `GetBySlug()` — product query + separate variants query
  - `ListByShop()` — like List but scoped to a shop slug
- [ ] Create `internal/handler/product.go` with:
  - `List()` — parse query params, call repo, return with pagination
  - `GetBySlug()` — get by slug, return 404 or product detail
  - `ListByShop()` — extract shop slug from URL, delegate to repo
- [ ] Wire in `main.go` with route group
- [ ] Test with curl:
  - `curl localhost:8080/api/v1/products` → all 10 products
  - `curl "localhost:8080/api/v1/products?limit=3"` → 3 products + `has_more: true` + `next_cursor`
  - `curl "localhost:8080/api/v1/products?limit=3&cursor=<cursor>"` → next 3
  - `curl "localhost:8080/api/v1/products?roast=light"` → only light roasts
  - `curl "localhost:8080/api/v1/products?shop=kettle"` → only Kettle & Stone products
  - `curl localhost:8080/api/v1/products/yirgacheffe` → full detail with 3 variants
  - `curl localhost:8080/api/v1/products/nonexistent` → 404
  - `curl localhost:8080/api/v1/shops/kettle/products` → Kettle's products only
  - `curl localhost:8080/api/v1/shops/nonexistent/products` → empty data array (not 404)

---

## What I'll review

1. **Cursor pagination**: Is it `LIMIT + 1`, not a separate COUNT query? Is the cursor base64-encoded?
2. **Dynamic filters**: Are all user inputs parameterized (`$N`), never concatenated?
3. **JOINs**: Are you selecting only the columns you need (not `SELECT *`)?
4. **Two queries for detail**: Product+shop in one query, variants in a separate query?
5. **Nullable handling**: Is `compare_at_price` a `*int` in the model?
6. **Error handling**: No `err.Error()` in 500 responses (remember Task 3 fix)?
7. **Limit validation**: Is there a max limit (50)?
8. **Models**: Are `ProductSummary` and `ProductDetail` separate structs?

This is the hardest task so far. Take your time, think about each query before writing it. Ping me when done.
