# Task 3: Shops API — List + Get + Seed Data + Repository Pattern

> **Assigned to**: Dinesh  
> **Status**: 🟡 Assigned  
> **Estimated time**: 2–2.5 hours  
> **Depends on**: Task 2 bug fixes (merge after fixing database.go)

---

## What you're building

Your first real API endpoints:
- `GET /api/v1/shops` — list all active roasters
- `GET /api/v1/shops/{slug}` — get one roaster by slug

Plus the seed data migration and the **repository pattern** — the layer between your HTTP handlers and the database.

By the end, this works:

```bash
$ curl http://localhost:8080/api/v1/shops | jq
{
  "data": [
    {
      "id": "shop_a1b2c3...",
      "slug": "kettle",
      "name": "Kettle & Stone",
      "city": "Bengaluru",
      ...
    },
    ...
  ],
  "count": 4
}

$ curl http://localhost:8080/api/v1/shops/kettle | jq
{
  "id": "shop_a1b2c3...",
  "slug": "kettle",
  "name": "Kettle & Stone",
  ...
}

$ curl http://localhost:8080/api/v1/shops/nonexistent
{
  "error": {
    "code": "not_found",
    "message": "shop not found"
  }
}
```

---

## New Concept: The Repository Pattern

Right now your project has: `handler → database`. The handler directly calls `pool.Query(...)`. This works but it creates problems:

1. **Testing**: To test a handler, you need a real database running. You can't mock the database because the handler has a direct `*pgxpool.Pool` reference.
2. **Mixing concerns**: The handler knows about HTTP (parsing requests, writing responses) AND SQL (writing queries). Two reasons to change = violation of Single Responsibility.
3. **Duplication**: If two handlers need the same query ("get shop by slug"), they each write the SQL independently.

The **repository pattern** adds a layer:

```
handler  →  repository  →  database
(HTTP)      (queries)       (pgxpool)
```

- **Handler**: Knows about HTTP. Parses the request, calls the repository, writes the response.
- **Repository**: Knows about SQL. Writes queries, scans rows into Go structs, returns domain objects.
- **Database**: Just the pool. Knows nothing.

### Why this matters for your career

Every Go codebase at any serious company uses some version of this pattern. Sometimes it's called "store", "dao", "data layer", or "repository". The name varies but the shape is the same: **isolate database access behind an interface**.

The word **interface** is key. In Go:

```go
// This is what the handler depends on (an interface — a contract)
type ShopRepository interface {
    List(ctx context.Context) ([]Shop, error)
    GetBySlug(ctx context.Context, slug string) (*Shop, error)
}

// This is the real implementation (talks to Postgres)
type PostgresShopRepository struct {
    pool *pgxpool.Pool
}

// This could be a test implementation (no database needed)
type MockShopRepository struct {
    shops []Shop
}
```

The handler takes `ShopRepository` (the interface), not `*PostgresShopRepository` (the concrete type). This means:
- In production: you pass the real Postgres implementation
- In tests: you pass a mock that returns hardcoded data
- The handler doesn't know or care which one it's talking to

This is called **dependency inversion** — one of the SOLID principles. The handler depends on an abstraction (interface), not a concrete implementation.

### New Concept: Go Interfaces are Implicit

In Java, you'd write `class PostgresShopRepo implements ShopRepository`. In Go, **you don't declare that you implement an interface**. If your struct has the right methods, it automatically satisfies the interface:

```go
// Interface
type ShopRepository interface {
    List(ctx context.Context) ([]Shop, error)
    GetBySlug(ctx context.Context, slug string) (*Shop, error)
}

// This struct implements ShopRepository WITHOUT saying so:
type PostgresShopRepository struct { pool *pgxpool.Pool }

func (r *PostgresShopRepository) List(ctx context.Context) ([]Shop, error) { ... }
func (r *PostgresShopRepository) GetBySlug(ctx context.Context, slug string) (*Shop, error) { ... }

// Go checks at compile time: does PostgresShopRepository have List() and GetBySlug()?
// Yes → it implements ShopRepository. No `implements` keyword needed.
```

This is called **structural typing** (or duck typing, enforced at compile time). "If it walks like a duck and quacks like a duck, it's a duck." Java requires you to say "I'm a duck." Go just checks if you can walk and quack.

---

## Directory structure for this task

```
internal/
├── config/
│   └── config.go
├── handler/
│   ├── health.go
│   └── shop.go          ← NEW — HTTP handlers for shop endpoints
├── platform/
│   └── database.go
├── model/
│   └── shop.go           ← NEW — Shop struct (domain model)
└── repository/
    └── shop.go            ← NEW — ShopRepository interface + Postgres implementation
```

### Why `model/` is a separate package

The `Shop` struct gets used by both the handler (to serialize to JSON) and the repository (to scan from database rows). If it lived in either package, the other would need to import it, creating a dependency. Putting it in `model/` (or `domain/`) makes it a shared, dependency-free package.

---

## Part A: The domain model — `internal/model/shop.go`

```go
package model

import "time"

type Shop struct {
    ID                    string    `json:"id"`
    Slug                  string    `json:"slug"`
    Name                  string    `json:"name"`
    City                  string    `json:"city"`
    Description           string    `json:"description"`
    AccentColor           string    `json:"accent_color"`
    LogoURL               string    `json:"logo_url"`
    BannerURL             string    `json:"banner_url"`
    WebsiteURL            string    `json:"website_url,omitempty"`
    InstagramHandle       string    `json:"instagram_handle,omitempty"`
    FreeShippingThreshold int       `json:"free_shipping_threshold"`
    FlatShippingRate      int       `json:"flat_shipping_rate"`
    EstimatedDeliveryDays int       `json:"estimated_delivery_days"`
    CreatedAt             time.Time `json:"created_at"`
}
```

### New Concept: `json:"...,omitempty"`

```go
WebsiteURL string `json:"website_url,omitempty"`
```

`omitempty` means: if this field is the zero value (empty string for `string`, 0 for `int`, nil for pointer), **don't include it in the JSON output at all**. Without it, empty strings appear as `"website_url": ""` — ugly and wasteful.

Use `omitempty` for optional fields that might be empty. Don't use it for fields that should always appear (like `name`, `slug`, `city`).

### The `ID` question — UUID vs prefixed string

Our API spec says IDs should be prefixed: `shop_a1b2c3`. But Postgres stores them as UUID. Two approaches:

**Option A**: Store UUID in Postgres, prefix it in Go when serializing to JSON.  
**Option B**: Store the prefixed string in Postgres.

I recommend **Option A** — UUIDs are more efficient in Postgres (16 bytes vs ~40 bytes for a prefixed string) and you get native UUID functions. The prefix is a display concern, not a storage concern.

For now, keep it simple — just use the UUID string directly without a prefix. We can add the prefix as a presentation layer concern later. Don't over-engineer this.

---

## Part B: The repository — `internal/repository/shop.go`

Here's what you build:

```go
package repository

import (
    "context"
    "github.com/dineshxd/ember/internal/model"
)

// ShopRepository defines the contract for shop data access
type ShopRepository interface {
    List(ctx context.Context) ([]model.Shop, error)
    GetBySlug(ctx context.Context, slug string) (*model.Shop, error)
}
```

Then the Postgres implementation in the same file (or a separate `shop_postgres.go`):

```go
type PostgresShopRepository struct {
    pool *pgxpool.Pool
}

func NewPostgresShopRepository(pool *pgxpool.Pool) *PostgresShopRepository {
    return &PostgresShopRepository{pool: pool}
}
```

### The `List` method

```go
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
        err := rows.Scan(
            &s.ID, &s.Slug, &s.Name, &s.City, &s.Description, 
            &s.AccentColor, &s.LogoURL, &s.BannerURL, &s.WebsiteURL,
            &s.InstagramHandle, &s.FreeShippingThreshold, 
            &s.FlatShippingRate, &s.EstimatedDeliveryDays, &s.CreatedAt,
        )
        if err != nil {
            return nil, fmt.Errorf("scan shop row: %w", err)
        }
        shops = append(shops, s)
    }
    
    // rows.Err() catches errors that happened during iteration
    if err := rows.Err(); err != nil {
        return nil, fmt.Errorf("iterate shop rows: %w", err)
    }
    
    return shops, nil
}
```

### New Concept: `rows.Close()` and `defer`

```go
rows, err := r.pool.Query(ctx, "SELECT ...")
defer rows.Close()
```

`Query` borrows a connection from the pool and starts streaming rows. `rows.Close()` releases that connection back to the pool. If you forget to close rows, **you leak a connection**. Do this 25 times and your pool is exhausted — every new query hangs waiting for a free connection. Your server freezes, no errors in the log, just silence. Brutal to debug.

`defer rows.Close()` guarantees the connection returns to the pool even if your scan loop panics midway.

### New Concept: `rows.Scan()` — Mapping DB columns to Go struct fields

```go
err := rows.Scan(&s.ID, &s.Slug, &s.Name, ...)
```

`Scan` reads the current row's columns **in order** and writes them into the pointers you provide. The `&` is critical — you're passing addresses so `Scan` can write into your struct fields.

**The order must match your SELECT column order exactly.** If your SELECT says `id, slug, name` but your Scan says `&s.Name, &s.Slug, &s.ID`, you'll get name in the ID field. No error — just wrong data. This is the main downside of raw SQL vs an ORM.

Tip: always put your SELECT columns on separate lines and your Scan pointers in the same order. Makes it easy to verify visually.

### New Concept: `rows.Err()`

After the `for rows.Next()` loop, always check `rows.Err()`. The loop might exit not because there are no more rows, but because an error occurred during network read. `rows.Next()` returns false for both cases. `rows.Err()` tells you which one.

### The `GetBySlug` method

```go
func (r *PostgresShopRepository) GetBySlug(ctx context.Context, slug string) (*model.Shop, error) {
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
        return nil, err   // caller checks if this is pgx.ErrNoRows
    }
    return &s, nil
}
```

### New Concept: `QueryRow` vs `Query`

- `Query` returns multiple rows. You iterate with `rows.Next()`.
- `QueryRow` returns exactly one row. You call `.Scan()` directly.

If `QueryRow` finds no rows, `Scan` returns `pgx.ErrNoRows`. This is NOT a bug — it's how you detect "not found." The handler checks for this error and returns a 404.

### New Concept: `$1` — Parameterized Queries (SQL Injection Prevention)

```sql
WHERE slug = $1
```

**NEVER** do this:

```go
// ❌ SQL INJECTION — anyone can drop your database
query := "SELECT * FROM shops WHERE slug = '" + slug + "'"
```

If `slug` is `'; DROP TABLE shops; --`, congratulations, your database is gone.

`$1` is a **parameter placeholder**. `pgx` sends the query and the parameter separately to Postgres. The database engine knows `$1` is a value, not SQL code. It's physically impossible to inject SQL this way.

In `pgx`, parameters are positional: `$1` is the first argument after the query string, `$2` is the second, etc.

---

## Part C: The handler — `internal/handler/shop.go`

```go
package handler

type ShopHandler struct {
    repo repository.ShopRepository   // interface, not concrete type
}

func NewShopHandler(repo repository.ShopRepository) *ShopHandler {
    return &ShopHandler{repo: repo}
}
```

### List handler

```go
func (h *ShopHandler) List(w http.ResponseWriter, r *http.Request) {
    shops, err := h.repo.List(r.Context())
    if err != nil {
        // return 500 with error envelope
    }
    
    // return JSON: { "data": [...], "count": N }
}
```

### GetBySlug handler

```go
func (h *ShopHandler) GetBySlug(w http.ResponseWriter, r *http.Request) {
    slug := chi.URLParam(r, "slug")    // extract {slug} from URL
    
    shop, err := h.repo.GetBySlug(r.Context(), slug)
    if err != nil {
        if errors.Is(err, pgx.ErrNoRows) {
            // return 404 with error envelope
        }
        // return 500
    }
    
    // return JSON: the shop object
}
```

### New Concept: `chi.URLParam`

```go
// Route definition:
r.Get("/api/v1/shops/{slug}", shopHandler.GetBySlug)

// In the handler:
slug := chi.URLParam(r, "slug")   // extracts the {slug} part from the URL
```

If the request is `GET /api/v1/shops/kettle`, then `slug` = `"kettle"`.

### New Concept: Writing a JSON response helper

You'll be writing `w.Header().Set("Content-Type", "application/json")` and `json.NewEncoder(w).Encode(...)` in every handler. That's repetitive. Create a helper:

```go
// You can put this in internal/handler/response.go

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, code string, message string) {
    writeJSON(w, status, map[string]interface{}{
        "error": map[string]string{
            "code":    code,
            "message": message,
        },
    })
}
```

Then in handlers:

```go
writeJSON(w, http.StatusOK, map[string]interface{}{
    "data":  shops,
    "count": len(shops),
})

writeError(w, http.StatusNotFound, "not_found", "shop not found")
```

This keeps your handlers clean and your error format consistent (matching the OpenAPI spec).

---

## Part D: Wire it up in `main.go`

```go
// After pool creation:
shopRepo := repository.NewPostgresShopRepository(pool)
shopHandler := handler.NewShopHandler(shopRepo)

// Routes:
r.Get("/healthz", healthHandler.ServeHTTP)
r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", shopHandler.List)
    r.Get("/shops/{slug}", shopHandler.GetBySlug)
})
```

### New Concept: `r.Route()` — Route Groups

```go
r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", ...)        // matches /api/v1/shops
    r.Get("/shops/{slug}", ...) // matches /api/v1/shops/kettle
})
```

`r.Route` creates a sub-router with a prefix. All routes inside inherit the prefix. This keeps your route definitions DRY and organized. Later you'll add middleware to specific groups (e.g., auth middleware on `/api/v1/admin/*`).

---

## Part E: Seed data migration

Create `migrations/20260616000003_seed_data.sql`. Use the seed SQL from the Task 2 doc — it has all 4 roasters, 10 products, and 30 variants. Update the shops INSERT to include the new columns:

```sql
INSERT INTO shops (slug, name, city, description, accent_color, logo_url, banner_url, 
                   contact_email, free_shipping_threshold, flat_shipping_rate, estimated_delivery_days) 
VALUES
    ('kettle', 'Kettle & Stone', 'Bengaluru', 'Clean, washed single origins built for the pour-over crowd.', 
     '#3f6f5f', '', '', 'hello@kettlestone.in', 79900, 6000, 4),
    ...
```

Leave `logo_url` and `banner_url` as empty strings for now — we'll add image upload later. The API will return them as empty, and the frontend can show a fallback/placeholder.

---

## Your checklist

- [ ] Fix `database.go` bugs from Task 2 review (error check order + ping error)
- [ ] Create `internal/model/shop.go` with Shop struct
- [ ] Create `internal/repository/shop.go` with:
  - `ShopRepository` interface
  - `PostgresShopRepository` struct
  - `List()` and `GetBySlug()` methods
- [ ] Create `internal/handler/shop.go` with:
  - `ShopHandler` struct taking `ShopRepository` interface
  - `List()` handler
  - `GetBySlug()` handler
- [ ] Create `internal/handler/response.go` with `writeJSON` and `writeError` helpers
- [ ] Wire everything in `main.go` with `r.Route("/api/v1", ...)`
- [ ] Create seed data migration and run `goose up`
- [ ] Test with curl:
  - `curl localhost:8080/api/v1/shops` → 4 shops
  - `curl localhost:8080/api/v1/shops/kettle` → Kettle & Stone
  - `curl localhost:8080/api/v1/shops/nonexistent` → 404 error
- [ ] Verify: error responses match the API spec format `{"error": {"code": "...", "message": "..."}}`

---

## What I'll review

1. **Repository interface**: Is `ShopRepository` an interface? Does the handler depend on the interface, not the concrete type?
2. **Error handling**: Is `pgx.ErrNoRows` checked with `errors.Is()`? Are errors wrapped with context?
3. **SQL safety**: Are all queries parameterized (`$1`), not string-concatenated?
4. **`rows.Close()`**: Is it deferred?
5. **`rows.Err()`**: Is it checked after the loop?
6. **JSON response format**: Does it match the OpenAPI spec?
7. **Handler helpers**: Are `writeJSON` and `writeError` extracted, not copy-pasted?
8. **Route group**: Is `/api/v1` a chi route group?

Go. This is where the API comes alive.
