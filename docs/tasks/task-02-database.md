# Task 2: PostgreSQL Connection + First Migration

> **Assigned to**: Dinesh  
> **Status**: 🟡 Assigned  
> **Estimated time**: 1.5–2 hours  
> **Depends on**: Task 1 (merged ✅)

---

## What you're building

1. A Postgres database running in Docker
2. A Go connection to that database using `pgx` with connection pooling
3. A migration system using `goose` to version your schema
4. Your first two migrations: `shops` table and `products` + `variants` tables
5. A seed script that loads the 4 roasters + 10 products from the prototype

By the end, you'll `curl /healthz` and see the database status in the response, and the 4 roasters with all their coffees will be sitting in Postgres ready to be queried.

---

## Part A: Docker Compose for Postgres

Create a `docker-compose.yml` at the project root:

```yaml
services:
  postgres:
    image: postgres:17-alpine
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: ember
      POSTGRES_PASSWORD: ember_dev
      POSTGRES_DB: ember_dev
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

That's it. No pgAdmin, no extras. We connect directly with `psql` or our Go code.

Run it:
```bash
docker compose up -d postgres
```

Verify it's alive:
```bash
docker compose exec postgres psql -U ember -d ember_dev -c "SELECT 1;"
```

### New Concept: Why Docker for Postgres?

You could install Postgres natively on Windows. But then:
- Your machine has a permanent Postgres service running
- Version conflicts if you have multiple projects
- "Works on my machine" when deploying

Docker gives you a disposable, reproducible database. `docker compose down -v` = clean slate. `docker compose up` = same exact Postgres version every time.

---

## Part B: Connect from Go with `pgx`

### New Concept: Why `pgx` and not `database/sql`?

Go has a built-in database package `database/sql`. It works with any SQL database through drivers. So why use `pgx` directly?

```
┌─────────────────────────────────────────────┐
│  Your Code                                   │
│      │                                       │
│      ▼                                       │
│  database/sql  (generic interface)           │
│      │                                       │
│      ▼                                       │
│  pgx driver  (translates to Postgres wire)   │
│      │                                       │
│      ▼                                       │
│  PostgreSQL                                  │
└─────────────────────────────────────────────┘
```

`database/sql` is a generic interface — it works with MySQL, SQLite, Postgres, etc. But generic means lowest common denominator. You lose Postgres-specific features like:
- `LISTEN/NOTIFY` (real-time notifications)
- `COPY` (bulk insert, 100x faster than INSERT)
- Native UUID, jsonb, array types
- Better error handling (Postgres error codes)

`pgx` can work in two modes:
1. **Through `database/sql`** — use it as a driver, get `database/sql` compatibility
2. **Directly** — use `pgxpool` for native Postgres access with all features

We'll use **`pgxpool` directly**. It gives us connection pooling built-in and access to everything Postgres offers.

### New Concept: Connection Pooling

Opening a database connection is expensive — TCP handshake, TLS negotiation, authentication. If every HTTP request opens a new connection and closes it, you're wasting ~50ms per request just on connection setup.

A **connection pool** keeps N connections open permanently. When your code needs to talk to the database, it borrows a connection from the pool, uses it, then returns it. No setup cost.

```
┌──────────────┐          ┌──────────┐
│  HTTP Req 1  │──borrow──│ Conn #1  │──query──▶ Postgres
│  HTTP Req 2  │──borrow──│ Conn #2  │──query──▶ Postgres
│  HTTP Req 3  │──wait────│          │  (both busy, wait for one to return)
└──────────────┘          └──────────┘
                          Connection Pool
```

`pgxpool.Pool` is the pool. You create ONE at startup, pass it everywhere, and it manages connections for you.

```go
pool, err := pgxpool.New(ctx, connString)
// pool is safe to use from multiple goroutines
// pool.Query(), pool.QueryRow(), pool.Exec() — all borrow and return automatically
```

### What to build: `internal/platform/database.go`

Create a new package `internal/platform/` for shared infrastructure. The database connection goes here:

```
internal/
├── config/
│   └── config.go
├── handler/
│   └── health.go
└── platform/
    └── database.go     ← NEW
```

In `database.go`, write a function:

```go
package platform

func NewDatabasePool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
    // 1. Parse the connection string into a pgxpool.Config
    //    pgxpool.ParseConfig(databaseURL)
    //
    // 2. Set pool config:
    //    config.MaxConns = 25              // max open connections
    //    config.MinConns = 5               // keep at least 5 alive
    //    config.MaxConnLifetime = 1 hour   // recycle connections after 1 hour
    //    config.MaxConnIdleTime = 30 min   // close idle connections after 30 min
    //
    // 3. Create the pool:
    //    pgxpool.NewWithConfig(ctx, config)
    //
    // 4. Ping the database to verify the connection:
    //    pool.Ping(ctx)
    //
    // 5. Return the pool (or error)
}
```

The connection string format (also called DSN or DATABASE_URL):
```
postgres://ember:ember_dev@localhost:5432/ember_dev?sslmode=disable
```

### Update config.go

Add `DatabaseURL` to your Config struct:

```go
type Config struct {
    Port        string
    Env         string
    Version     string
    DatabaseURL string  // NEW
}

// In Load():
DatabaseURL: getEnv("DATABASE_URL", "postgres://ember:ember_dev@localhost:5432/ember_dev?sslmode=disable"),
```

### Update main.go

Wire the database pool into main.go:

```go
func main() {
    // ... existing config and slog setup ...
    
    // Connect to database
    pool, err := platform.NewDatabasePool(context.Background(), cfg.DatabaseURL)
    if err != nil {
        slog.Error("failed to connect to database", "error", err)
        os.Exit(1)
    }
    defer pool.Close()  // close all connections when main exits
    
    slog.Info("database connected")
    
    // ... rest of server setup ...
}
```

### New Concept: `defer`

You've probably seen `defer` but let me make sure you understand it deeply:

```go
pool, err := platform.NewDatabasePool(...)
defer pool.Close()  // this runs when the enclosing function (main) returns
```

`defer` schedules a function call to run when the surrounding function exits — whether it exits normally or via a panic. It's Go's version of `finally` in Java.

Key rules:
1. **Deferred calls execute in LIFO order** (stack — last deferred = first executed)
2. **Arguments are evaluated immediately**, not when the deferred call runs:
   ```go
   x := 10
   defer fmt.Println(x)  // prints 10, not 20
   x = 20
   ```
3. **Use defer for cleanup**: closing files, connections, releasing locks, cancelling contexts

In our case: if the server crashes, `defer pool.Close()` ensures database connections are properly released back to Postgres. Without this, Postgres would keep those connections reserved until they time out (default: forever), and you'd eventually run out of connection slots.

---

## Part C: Migrations with `goose`

### New Concept: Why Migrations?

You could SSH into the server, open `psql`, and type `CREATE TABLE shops (...)`. But then:
- Nobody knows what schema changes were made
- You can't reproduce the database on another machine
- Rolling back a bad change means remembering what you did
- Your teammate (or future you) has no idea what the schema looks like

**Migrations** are versioned SQL files. Each one is a change to the schema (create table, add column, create index). They run in order. They're tracked in a `goose_db_version` table so goose knows which ones have already been applied.

### Install goose

```bash
go install github.com/pressly/goose/v3/cmd/goose@latest
```

This installs the `goose` CLI to your `$GOPATH/bin`. Make sure that's in your PATH.

### Create migration files

```bash
mkdir -p migrations
```

Create your first migration. The naming convention is `YYYYMMDDHHMMSS_description.sql`:

**`migrations/20260616000001_create_shops.sql`**

```sql
-- +goose Up
CREATE TABLE shops (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                    TEXT NOT NULL UNIQUE,
    name                    TEXT NOT NULL,
    city                    TEXT NOT NULL,
    description             TEXT NOT NULL DEFAULT '',
    accent_color            TEXT NOT NULL DEFAULT '#000000',
    free_shipping_threshold INT  NOT NULL DEFAULT 0,  -- in paise
    active                  BOOLEAN NOT NULL DEFAULT true,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Slug lookups will be frequent (every storefront page load)
CREATE UNIQUE INDEX idx_shops_slug ON shops(slug);

-- +goose Down
DROP TABLE IF EXISTS shops;
```

**`migrations/20260616000002_create_products_and_variants.sql`**

```sql
-- +goose Up
CREATE TABLE categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    sort_order  INT  NOT NULL DEFAULT 0
);

CREATE TABLE products (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id         UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    category_id     UUID NOT NULL REFERENCES categories(id),
    name            TEXT NOT NULL,
    slug            TEXT NOT NULL,
    description     TEXT NOT NULL DEFAULT '',
    origin          TEXT NOT NULL DEFAULT '',
    roast_level     TEXT NOT NULL DEFAULT 'medium',
    process         TEXT NOT NULL DEFAULT '',
    altitude        TEXT NOT NULL DEFAULT '',
    tasting_notes   TEXT[] NOT NULL DEFAULT '{}',
    featured        BOOLEAN NOT NULL DEFAULT false,
    active          BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    
    -- A product slug must be unique within a shop
    UNIQUE (shop_id, slug)
);

-- Cross-shop browsing: query all active products, newest first
CREATE INDEX idx_products_active ON products(active, created_at DESC);

-- Shop storefront: query products for a specific shop
CREATE INDEX idx_products_shop ON products(shop_id, active);

CREATE TABLE variants (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size        TEXT NOT NULL,          -- '250g', '500g', '1kg'
    grind       TEXT NOT NULL,          -- 'Whole bean', 'Filter', etc.
    price       INT  NOT NULL,          -- in paise (65000 = ₹650)
    stock       INT  NOT NULL DEFAULT 0,
    sku         TEXT NOT NULL UNIQUE,   -- e.g., 'KS-YIRG-250-WB'
    active      BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    
    -- Each product has unique size+grind combinations
    UNIQUE (product_id, size, grind)
);

-- +goose Down
DROP TABLE IF EXISTS variants;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
```

### New Concept: Why these specific indexes?

Without indexes, Postgres scans every row to find matches (like reading every page of a book to find a word). An index is like the book's index — jump directly to the right page.

I added 3 indexes. Each one matches a specific query pattern from our API spec:

| Index | Query it speeds up | API endpoint |
|---|---|---|
| `idx_shops_slug` | `WHERE slug = 'kettle'` | `GET /api/v1/shops/{slug}` |
| `idx_products_active` | `WHERE active = true ORDER BY created_at DESC` | `GET /api/v1/products` (browse all) |
| `idx_products_shop` | `WHERE shop_id = ? AND active = true` | `GET /api/v1/shops/{slug}/products` |

**Rule**: Don't add indexes you can't justify with a query. Every index slows down writes (INSERT/UPDATE must update the index too). We add the minimum set that covers our read patterns.

### New Concept: `TEXT[]` — Postgres arrays

```sql
tasting_notes TEXT[] NOT NULL DEFAULT '{}',
```

Postgres has native array types. `TEXT[]` is an array of strings. This is one of those Postgres-specific features that `database/sql` can't handle well but `pgx` handles natively.

We could normalize tasting notes into a separate `tasting_notes` table with a many-to-many relationship. But for read-heavy, rarely-updated data like flavor notes, an array column is simpler and faster (one less JOIN).

### Run migrations

```bash
goose -dir migrations postgres "postgres://ember:ember_dev@localhost:5432/ember_dev?sslmode=disable" up
```

Verify:
```bash
goose -dir migrations postgres "postgres://ember:ember_dev@localhost:5432/ember_dev?sslmode=disable" status
```

---

## Part D: Seed Data

Create **`migrations/20260616000003_seed_data.sql`**:

This is a migration too — seed data is part of the versioned schema for development. In production, you'd use a separate seed script, but for now this is fine.

```sql
-- +goose Up

-- Categories
INSERT INTO categories (slug, name, sort_order) VALUES
    ('single-origin', 'Single Origin', 1),
    ('blends', 'Blends', 2),
    ('decaf', 'Decaf', 3);

-- Shops (the 4 roasters from the prototype)
INSERT INTO shops (slug, name, city, description, accent_color, free_shipping_threshold) VALUES
    ('kettle', 'Kettle & Stone', 'Bengaluru', 'Clean, washed single origins built for the pour-over crowd.', '#3f6f5f', 79900),
    ('slowpour', 'Slowpour', 'Mumbai', 'Loud, fruit-forward naturals. Coffee that tastes like jam.', '#a8443c', 99900),
    ('drift', 'Drift Roasters', 'Goa', 'Easygoing coastal blends, made for milk and slow mornings.', '#9a6b2f', 89900),
    ('highland', 'Highland Estate', 'Chikmagalur', 'Estate-direct Indian coffee, grown where it all began.', '#6a5a8a', 69900);

-- Products
-- Note: we need the shop_id and category_id from the rows we just inserted.
-- We use subqueries to reference them by slug (stable) instead of UUID (random).

INSERT INTO products (shop_id, category_id, name, slug, description, origin, roast_level, process, altitude, tasting_notes, featured) VALUES
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Yirgacheffe', 'yirgacheffe', 'Bright and floral with a tea-like body. Tastes like a spring morning — delicate, perfumed, clean on the finish.', 'Ethiopia', 'light', 'Washed', '1,900–2,200m', ARRAY['Jasmine','Bergamot','Peach'], true),
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Antigua', 'antigua', 'A classic, comforting cup. Rounded chocolate sweetness, gentle citrus lift, a nutty lingering finish.', 'Guatemala', 'medium', 'Washed', '1,500–1,700m', ARRAY['Cocoa','Orange','Almond'], false),
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Panama Geisha', 'panama-geisha', 'The one we wait all year for. Wildly aromatic and tea-like, with lychee and honey notes that evolve as it cools.', 'Panama', 'light', 'Washed', '1,700–1,900m', ARRAY['Jasmine','Lychee','Honey'], true),
    ((SELECT id FROM shops WHERE slug='slowpour'), (SELECT id FROM categories WHERE slug='single-origin'), 'Sidamo Natural', 'sidamo-natural', 'Dried whole with the fruit on, so it drinks like a glass of berries. Big, jammy, and unapologetically loud.', 'Ethiopia', 'light', 'Natural', '1,800–2,000m', ARRAY['Blueberry','Cocoa','Wine'], true),
    ((SELECT id FROM shops WHERE slug='slowpour'), (SELECT id FROM categories WHERE slug='single-origin'), 'Fazenda Natural', 'fazenda-natural', 'Nutty, sweet and easygoing. The natural process gives it a soft cherry edge over a peanut-brittle base.', 'Brazil', 'medium', 'Natural', '1,100–1,300m', ARRAY['Peanut','Caramel','Cherry'], false),
    ((SELECT id FROM shops WHERE slug='drift'), (SELECT id FROM categories WHERE slug='blends'), 'The Drift Blend', 'drift-blend', 'Our everyday signature — forgiving and full-bodied. Sweet as espresso, smooth through a filter.', 'House Blend', 'medium-dark', 'Blend', 'Mixed', ARRAY['Toffee','Cherry','Cedar'], true),
    ((SELECT id FROM shops WHERE slug='drift'), (SELECT id FROM categories WHERE slug='decaf'), 'Nightcap Decaf', 'nightcap-decaf', 'All of the ritual, none of the buzz. Naturally decaffeinated with sugarcane so the sweetness stays put.', 'Colombia', 'medium', 'Sugarcane EA', '1,600m', ARRAY['Cocoa nib','Plum','Brown sugar'], false),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Chikmagalur Estate', 'chikmagalur-estate', 'Grown where Indian coffee began. Soft caramel sweetness, dried-fruit depth, a warm spiced tail.', 'India', 'medium', 'Natural', '1,100–1,400m', ARRAY['Caramel','Fig','Spice'], true),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Monsoon Malabar', 'monsoon-malabar', 'Aged in the Malabar coast monsoon winds. Bold, low-acid, syrupy — built for milk and big mugs.', 'India', 'dark', 'Monsooned', '1,000–1,200m', ARRAY['Dark chocolate','Pepper','Oak'], false),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Baba Budangiri', 'baba-budangiri', 'From the hills where the first beans were smuggled into India. Bright, honeyed, and surprisingly tea-like.', 'India', 'light', 'Washed', '1,400–1,600m', ARRAY['Citrus','Honey','Black tea'], false);

-- Variants (each product gets 3 sizes × 1 default grind = 3 variants to start)
-- We'll use a naming convention for SKUs: SHOP-PRODUCT-SIZE-GRIND
-- Pricing: 250g = base price, 500g = base × 1.9, 1kg = base × 3.4

-- Helper: we generate variants for each product with a cross join pattern
-- For now, let's do it explicitly to keep it clear

-- Yirgacheffe (base ₹650 = 65000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '250g', 'Whole bean', 65000, 50, 'KS-YIRG-250-WB'),
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '500g', 'Whole bean', 123500, 30, 'KS-YIRG-500-WB'),
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '1kg', 'Whole bean', 221000, 15, 'KS-YIRG-1KG-WB');

-- Antigua (base ₹620 = 62000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='antigua'), '250g', 'Whole bean', 62000, 40, 'KS-ANTI-250-WB'),
    ((SELECT id FROM products WHERE slug='antigua'), '500g', 'Whole bean', 117800, 25, 'KS-ANTI-500-WB'),
    ((SELECT id FROM products WHERE slug='antigua'), '1kg', 'Whole bean', 210800, 10, 'KS-ANTI-1KG-WB');

-- Panama Geisha (base ₹1200 = 120000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='panama-geisha'), '250g', 'Whole bean', 120000, 20, 'KS-GEIS-250-WB'),
    ((SELECT id FROM products WHERE slug='panama-geisha'), '500g', 'Whole bean', 228000, 10, 'KS-GEIS-500-WB'),
    ((SELECT id FROM products WHERE slug='panama-geisha'), '1kg', 'Whole bean', 408000, 5, 'KS-GEIS-1KG-WB');

-- Sidamo Natural (base ₹680 = 68000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '250g', 'Whole bean', 68000, 45, 'SP-SIDA-250-WB'),
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '500g', 'Whole bean', 129200, 20, 'SP-SIDA-500-WB'),
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '1kg', 'Whole bean', 231200, 10, 'SP-SIDA-1KG-WB');

-- Fazenda Natural (base ₹540 = 54000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '250g', 'Whole bean', 54000, 60, 'SP-FAZE-250-WB'),
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '500g', 'Whole bean', 102600, 30, 'SP-FAZE-500-WB'),
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '1kg', 'Whole bean', 183600, 15, 'SP-FAZE-1KG-WB');

-- The Drift Blend (base ₹520 = 52000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='drift-blend'), '250g', 'Whole bean', 52000, 80, 'DR-DRFT-250-WB'),
    ((SELECT id FROM products WHERE slug='drift-blend'), '500g', 'Whole bean', 98800, 40, 'DR-DRFT-500-WB'),
    ((SELECT id FROM products WHERE slug='drift-blend'), '1kg', 'Whole bean', 176800, 20, 'DR-DRFT-1KG-WB');

-- Nightcap Decaf (base ₹600 = 60000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '250g', 'Whole bean', 60000, 35, 'DR-NIGH-250-WB'),
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '500g', 'Whole bean', 114000, 20, 'DR-NIGH-500-WB'),
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '1kg', 'Whole bean', 204000, 10, 'DR-NIGH-1KG-WB');

-- Chikmagalur Estate (base ₹480 = 48000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '250g', 'Whole bean', 48000, 70, 'HL-CHIK-250-WB'),
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '500g', 'Whole bean', 91200, 35, 'HL-CHIK-500-WB'),
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '1kg', 'Whole bean', 163200, 20, 'HL-CHIK-1KG-WB');

-- Monsoon Malabar (base ₹460 = 46000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '250g', 'Whole bean', 46000, 55, 'HL-MONS-250-WB'),
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '500g', 'Whole bean', 87400, 30, 'HL-MONS-500-WB'),
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '1kg', 'Whole bean', 156400, 15, 'HL-MONS-1KG-WB');

-- Baba Budangiri (base ₹520 = 52000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '250g', 'Whole bean', 52000, 40, 'HL-BABA-250-WB'),
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '500g', 'Whole bean', 98800, 20, 'HL-BABA-500-WB'),
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '1kg', 'Whole bean', 176800, 10, 'HL-BABA-1KG-WB');

-- +goose Down
DELETE FROM variants;
DELETE FROM products;
DELETE FROM categories;
DELETE FROM shops;
```

---

## Part E: Update `/healthz` to include database status

Now that we have a database connection, the health check should verify it's alive:

Update `HealthHandler` to accept the database pool and ping it:

```go
type HealthHandler struct {
    startTime time.Time
    version   string
    db        *pgxpool.Pool   // NEW — pass the pool in
}

func NewHealthHandler(version string, db *pgxpool.Pool) *HealthHandler { ... }

func (h *HealthHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    // Ping the database using the REQUEST's context
    dbStatus := "ok"
    if err := h.db.Ping(r.Context()); err != nil {
        dbStatus = "unhealthy"
    }

    // Include db status in response
    // ...
}
```

Response should now be:
```json
{
  "status": "ok",
  "version": "0.1.0",
  "uptime_seconds": 42,
  "database": "ok"
}
```

Notice: `h.db.Ping(r.Context())`. This is `context.Context` in action. If the client disconnects while we're pinging the database, the context cancels, and the ping stops. This is why every I/O function takes a context.

---

## Your checklist

- [ ] Create `docker-compose.yml` with Postgres 17
- [ ] Start Postgres: `docker compose up -d postgres`
- [ ] Create `internal/platform/database.go` with `NewDatabasePool()`:
  - Parse config with `pgxpool.ParseConfig()`
  - Set pool limits (MaxConns, MinConns, lifetimes)
  - Ping to verify connection
  - Return the pool
- [ ] Add `DatabaseURL` to config with sensible default
- [ ] Wire the pool into `main.go`:
  - Create pool after config loads
  - `defer pool.Close()`
  - Pass pool to HealthHandler
  - Log "database connected" on success
- [ ] Install goose: `go install github.com/pressly/goose/v3/cmd/goose@latest`
- [ ] Create `migrations/` directory with 3 migration files:
  - `20260616000001_create_shops.sql`
  - `20260616000002_create_products_and_variants.sql`
  - `20260616000003_seed_data.sql`
- [ ] Run migrations: `goose -dir migrations postgres "..." up`
- [ ] Verify seed data: connect with psql and `SELECT * FROM shops;`
- [ ] Update `HealthHandler` to accept and ping the pool
- [ ] Test: `curl /healthz` should show `"database": "ok"`
- [ ] Test: stop Postgres, `curl /healthz` should show `"database": "unhealthy"`

---

## What I'll review

1. **Does the pool connect?** (slog should show "database connected")
2. **Are the migrations correct?** (tables created, data seeded)
3. **Pool config**: Did you set MaxConns, MinConns, and lifetimes?
4. **Context usage**: Is `r.Context()` used in the health ping, not `context.Background()`?
5. **Health check**: Does it degrade gracefully when DB is down? (return 200 with `"database": "unhealthy"`, not crash)
6. **`defer pool.Close()`**: Is it in main.go?
7. **No hardcoded connection strings**: DATABASE_URL comes from config/env

---

## Dependencies to install

```bash
go get github.com/jackc/pgx/v5
go get github.com/jackc/pgx/v5/pgxpool
```

Then `go mod tidy` to clean up.

---

Go. Ping me when it's done.
