# Ember — Architecture Thinking Journal

> **Project**: Ember — India's small-batch coffee roasters, in one place  
> **Author**: Dinesh  
> **Started**: 15 June 2026  
> **Status**: Pre-architecture, post-prototype  
> **Prototype**: [prototype/index.html](file:///d:/agent/ember/prototype/index.html)

---

## What this document is

This is not a clean architecture diagram. This is the **messy thinking** that happens before the clean diagram. Every decision here is debated, every trade-off is exposed, every "it depends" is resolved into an actual choice with reasoning.

If you read this and understand *why* each choice was made, you understand system design. Not because you memorized patterns — because you fought through the trade-offs yourself.

---

# Decision 1: Monolith vs Microservices vs Modular Monolith

## The instinct (and why it's wrong)

First instinct: "It's a marketplace with multiple roasters, so microservices — one for catalog, one for orders, one for payments, one for each roaster's storefront."

**Stop right there.** This is the #1 mistake junior-to-mid developers make. You're designing for Uber's traffic before you have Uber's problems.

## What the smart people actually say

### Martin Fowler — "MonolithFirst" (2015)

> *"Almost all the successful microservice stories have started with a monolith that got too big and was broken up. Almost all the cases where I've heard of a system that was built as a microservice system from scratch, it has ended up in serious trouble."*
>
> — [martinfowler.com/bliki/MonolithFirst.html](https://martinfowler.com/bliki/MonolithFirst.html)

This isn't some random blogger. This is the guy who literally wrote *Patterns of Enterprise Application Architecture*. His argument is simple: you don't know your domain boundaries well enough on day one to draw microservice lines. You'll draw them wrong, and then you're stuck with distributed system complexity AND wrong boundaries.

### Shopify — The Modular Monolith (2019-2023)

Here's the one that should really make you think. Shopify is **the** multi-vendor e-commerce platform. Millions of shops, billions in GMV. And they didn't go microservices. They went **modular monolith**.

> Shopify had **2.8 million lines of Ruby on Rails** code in a single monolith that had become a "Big Ball of Mud" — changes in tax calculations would unexpectedly break shipping rates due to tight coupling. Instead of splitting into microservices, they chose to modularize *within* the monolith, breaking it into "components" (independent units focused on specific business domains) while keeping a single deployable artifact. They even built [Packwerk](https://github.com/Shopify/packwerk), an open-source static analysis tool to enforce modularity boundaries.
>
> — Shopify Engineering: ["Deconstructing the Monolith"](https://shopify.engineering/deconstructing-the-monolith-designing-software-that-maximizes-developer-productivity) (2019)

Their reasoning:
- **Network calls are 1000x more expensive than function calls**. In a monolith, a catalog lookup is a function call. In microservices, it's a network round-trip with serialization, retry logic, circuit breakers, and a prayer.
- **Transaction boundaries**. When a customer checks out, you need to reserve inventory, create the order, and charge the card atomically. In a monolith, that's a database transaction. In microservices, that's a saga pattern with compensating transactions. For a startup, that's a saga of suffering.
- **Deployment simplicity**. One thing to deploy, one thing to monitor, one thing to rollback.

### What Shopify's modular monolith actually looks like

```
shopify/
├── components/
│   ├── catalog/         # Products, variants, collections
│   │   ├── app/
│   │   ├── models/
│   │   └── public_api/  # Only this is callable from outside
│   ├── checkout/        # Cart, orders, payment
│   ├── shipping/        # Rates, fulfillment
│   └── identity/        # Shops, auth
├── lib/                 # Shared utilities
└── config/
```

The key insight: **boundaries are enforced in code, not by network**. Component A can't reach into Component B's database tables directly — it goes through B's public API (which is just a Ruby module, not an HTTP endpoint). This gives you the isolation benefits of microservices without the distributed-system tax.

### Uber's DOMA — "Not Microservices, Not Monolith" (2020)

> Uber went hard into microservices early (~2,200+ critical services by 2020) and then wrote a landmark engineering blog post essentially saying "we went too far."

> *"Microservice architectures tend to introduce a number of challenges. As a system grows, the complexity that would have been in the codebase moves into the interactions between services."*
>
> — Uber Engineering: ["Introducing Domain-Oriented Microservice Architecture"](https://eng.uber.com/domain-oriented-microservice-architecture/) (July 2020)

Their solution — DOMA — groups microservices into **domains** (basically, bounded contexts). Each domain has a gateway service and internal services. External consumers only talk to the gateway. This is eerily similar to a modular monolith, except distributed.

**The lesson for us:** If Uber, with 2,200 services, is trying to move *toward* more monolithic boundaries… maybe we should start there.

## My inner debate

```
Brain A: "But what if Ember grows huge? We'll have to rewrite!"

Brain B: "Rewrite from what? A working, profitable product? That's called 
         a good problem. The rewrite-from-monolith-to-services path is 
         well-documented. The dig-yourself-out-of-premature-microservices 
         path is a graveyard."

Brain A: "But I want to learn microservices for interviews..."

Brain B: "You'll learn more system design by building a well-structured 
         monolith with clean boundaries than by fighting Kubernetes 
         configs. The modular monolith IS the interview answer — it 
         shows you understand that architecture is about trade-offs, 
         not buzzwords."

Brain A: "Fine. But what happens when one roaster gets crazy traffic?"

Brain B: "Horizontal scaling. Put the Go binary behind a load balancer 
         with 3 instances. PostgreSQL handles the reads. That covers 
         you to ~100K daily orders easily. When you're past that, 
         you have revenue to hire a team."
```

## ✅ Decision: Modular Monolith in Go

One Go binary. Clean internal package boundaries. No network calls between "services" — just function calls between well-defined interfaces.

```
ember/
├── cmd/
│   └── server/main.go           # Entry point
├── internal/
│   ├── shop/                    # Shop/roaster domain
│   │   ├── handler.go           # HTTP handlers
│   │   ├── service.go           # Business logic
│   │   ├── repository.go        # Data access
│   │   └── model.go             # Domain types
│   ├── catalog/                 # Products, variants, categories
│   ├── cart/                    # Cart logic (cross-shop)
│   ├── checkout/                # Cart → Orders splitting
│   ├── order/                   # Per-shop orders, fulfillment
│   ├── payment/                 # Razorpay integration
│   ├── auth/                    # JWT, sessions
│   └── platform/                # Shared infra (db, config, middleware)
├── pkg/                         # Truly reusable utilities
├── migrations/                  # SQL migrations
├── api/                         # OpenAPI specs (contract)
└── web/                         # Frontend (later)
```

**The rule**: `internal/cart` can call `internal/catalog` through its exported Service interface, but it CANNOT import `internal/catalog`'s repository or touch its database tables directly. That boundary is what makes this "modular." If we ever need to extract `catalog` into its own service, the interface already exists — we just put HTTP in front of it.

---

# Decision 2: REST vs gRPC vs GraphQL

## The contenders

| | REST | gRPC | GraphQL |
|---|---|---|---|
| **Format** | JSON over HTTP/1.1 (or 2) | Protobuf over HTTP/2 | JSON over HTTP |
| **Typing** | Loose (OpenAPI optional) | Strict (protobuf schema) | Strict (schema) |
| **Browser support** | Native | Needs grpc-web proxy | Native |
| **Tooling** | Universal | Strong but narrower | Strong but complex |
| **Performance** | Good enough | ~10x less payload than JSON | Variable (N+1 risk) |
| **Learning curve** | Low | Medium | Medium-High |

## What the big companies do

### Stripe — REST, obsessively well-designed

> Stripe is the gold standard of API design. They use REST, and their reasoning is documented in their [API reference](https://stripe.com/docs/api) and [engineering blog](https://stripe.com/blog/engineering):

> Stripe's API is resource-oriented with predictable URLs mapping to core objects (`/v1/charges`, `/v1/customers`). Every object has a unique `id` with human-readable prefixes (`ch_` for charges, `cus_` for customers, `pi_` for payment intents — instant context during debugging). They accept form-encoded requests and return consistent JSON. Every API change passes a cross-functional quality gate. They pioneered three-column API docs with language-aware, copy-pasteable code examples.
>
> — [Stripe API Design](https://stripe.com/docs/api)

Why REST? Because Stripe's API is **public-facing** — used by millions of developers with different languages, frameworks, skill levels. REST's universality is its superpower. Any language with an HTTP client can call it. No protobuf compilation step, no code generation required.

**Key Stripe principles we should steal:**
- Consistent resource naming (`/v1/products`, `/v1/orders`, `/v1/shops/{id}/products`)
- Expand parameters for related resources (avoid N+1)
- Idempotency keys on mutating operations
- Pagination with cursors, not offsets

### Google/Uber/Netflix — gRPC for internal, REST for external

> Netflix migrated to gRPC for internal services around 2015 — replacing handwritten HTTP client code with auto-generated Protobuf stubs. They built a "value-added" layer on top: custom load balancing, Eureka name resolution, retries, hedging, and integrated tracing (Zipkin). They even use Protobuf FieldMask to let clients request only specific fields.
>
> — [Netflix TechBlog: "Practical API Design at Netflix"](https://netflixtechblog.com/)

> But crucially: Google, Uber, Netflix — all three expose **REST** to external consumers. They all follow the same "bridge pattern": build internal services using gRPC for high-performance communication, deploy an API Gateway (e.g., Envoy, gRPC-Gateway) that accepts public REST/JSON and translates to internal gRPC calls.

The pattern is consistent: **gRPC between your own services, REST for the outside world.**

### When gRPC makes sense (and when it doesn't)

gRPC wins when:
- Services talk to each other **millions of times per second** (protobuf is ~10x smaller than JSON)
- You need **streaming** (bidirectional streams over HTTP/2)
- You control both client and server
- You have a **polyglot environment** (Go service calling Python service — protobuf generates both clients)

gRPC loses when:
- Your consumer is a **browser** (needs grpc-web, an extra proxy layer)
- You want developers to **curl** your API for debugging
- You have **one service** (monolith — there's no service-to-service)
- You're a small team and adding protobuf compilation to your build is overhead you don't need

## My inner debate

```
Brain A: "gRPC is more 'senior engineer' — it shows I know real systems."

Brain B: "No, picking gRPC for a monolith with no internal service calls  
         shows you picked technology to impress, not to solve a problem. 
         A senior engineer picks the boring thing that works."

Brain A: "But what if we add a notification service later? Or a 
         recommendation engine?"

Brain B: "Then we add gRPC for that specific internal call. That's a 
         10-line change to add a protobuf client. We don't need to 
         design the whole system around a future that may never happen."

Brain A: "What about GraphQL? The frontend would love it — no 
         over-fetching."

Brain B: "GraphQL is amazing for products with deeply nested, 
         relationship-heavy data where the frontend needs flexibility 
         — think Facebook's social graph, GitHub's repo/issue/PR tree. 
         
         Our data model is flat: shops have products, products have 
         variants, carts have items. That's 2-3 levels deep, max. 
         REST with expand parameters handles this cleanly. GraphQL 
         adds a resolver layer, caching complexity (Apollo), and 
         N+1 query risks that we'd have to solve.
         
         For Ember, GraphQL is a screwdriver when we need a hammer."
```

## Hey Dinesh, here's my take

I'm going with **REST (JSON over HTTP)** with an **OpenAPI 3.1 spec written first** (contract-first design). Here's why this is actually the more "senior" choice:

1. **We're a monolith.** gRPC solves service-to-service communication. We don't have services. We have packages.
2. **Our consumers are browsers.** React/Next.js frontend will call these APIs. REST is native. gRPC needs a proxy.
3. **Debugging.** `curl localhost:8080/api/v1/products` beats setting up a gRPC client every single time.
4. **Contract-first.** Writing the OpenAPI spec before the code means:
   - The frontend dev (future you or a teammate) can start building against the spec immediately
   - We get auto-generated Go server stubs and TypeScript client types
   - The API documentation is always accurate because it IS the source of truth

**What's your take on this?** If you're specifically interested in learning gRPC (which IS valuable for interviews), we could add it later for a specific internal use case — like an async order-processing worker that talks gRPC to the main service. That way you learn it where it makes sense, not where it's forced.

---

# Decision 3: The Database — PostgreSQL, but HOW?

## Why Postgres (not even debatable)

For a marketplace with ACID requirements (money, inventory, orders), the database choice is straightforward:

| | PostgreSQL | MongoDB | MySQL |
|---|---|---|---|
| **ACID transactions** | Full, rock-solid | "Multi-document" (bolted on) | Full (InnoDB) |
| **JSON support** | `jsonb` — indexed, queryable | Native (it's the whole thing) | JSON type (limited) |
| **Full-text search** | Built-in `tsvector` | Atlas Search | Requires plugin |
| **Row-Level Security** | Native | No | No |
| **Marketplace fit** | ✅ Perfect | ⚠️ Awkward for relations | ✅ Good but fewer features |

MongoDB would force us to denormalize everything and lose the relational integrity that makes marketplace data clean. When a roaster updates their shipping threshold, that change needs to be consistent everywhere — not "eventually consistent" across denormalized documents.

## The real question: Multi-tenant strategy

This is where it gets interesting. Ember is a marketplace — multiple shops (roasters) share one platform. How do we isolate their data?

### Option A: Shared tables + `shop_id` column (Row-Level Isolation)

```sql
CREATE TABLE products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id     UUID NOT NULL REFERENCES shops(id),
    name        TEXT NOT NULL,
    origin      TEXT,
    -- ...
);

-- Every query includes WHERE shop_id = ?
SELECT * FROM products WHERE shop_id = $1 AND category = 'Single Origin';
```

### Option B: Schema-per-shop (Schema-Level Isolation)

```sql
-- Each roaster gets their own schema
CREATE SCHEMA kettle_stone;
CREATE TABLE kettle_stone.products (...);

CREATE SCHEMA slowpour;
CREATE TABLE slowpour.products (...);
```

### Option C: Database-per-shop (Extreme Isolation)

Separate Postgres instance per shop. Maximum isolation, maximum operational complexity.

## What the industry does

### Citus (now part of Microsoft) — on multi-tenant Postgres

> Citus, the Postgres extension for distributed/multi-tenant workloads (now part of Microsoft), strongly recommends **shared tables with a tenant_id** (what they call "distribution column") for most SaaS applications. Their `create_distributed_table(table_name, 'tenant_id')` shards by tenant_id so queries route directly to the specific shard. Schema-per-tenant becomes an operational nightmare past ~50 tenants — migration management, connection pooling, monitoring all multiply by N. They even offer `isolate_tenant_to_new_shard` for noisy-neighbor isolation when a single tenant gets huge.
>
> — [Citus Documentation: Multi-tenant Applications](https://docs.citusdata.com/)

### Shopify — Shared tables, sharded by shop

Shopify uses shared tables with `shop_id` everywhere. At massive scale, they shard by shop_id (using a custom sharding layer), but the schema is shared.

### When schema-per-tenant makes sense

It makes sense when **tenants have radically different schemas** (like a platform where each tenant can add custom fields) or when **regulatory requirements** demand physical data isolation (healthcare, banking).

Coffee roasters selling beans don't have regulatory requirements. They all have the same data shape: products, variants, orders.

## Decision

**Shared tables + `shop_id` column.** Plus, we'll use **PostgreSQL Row-Level Security (RLS)** for the admin API — this means even if our application code has a bug that forgets `WHERE shop_id = ?`, the database itself will block the query from accessing another shop's data.

```sql
-- RLS policy: roaster_admin role can only see their own shop's data
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE POLICY shop_isolation ON products
    USING (shop_id = current_setting('app.current_shop_id')::uuid);

-- In Go, before roaster API calls:
-- db.Exec("SET app.current_shop_id = $1", shopID)
```

This is defense-in-depth. The application layer checks `shop_id`. The database layer enforces it. A bug in one can't leak data.

> **Hey Dinesh** — this RLS pattern is genuinely impressive in interviews. Most candidates say "just add WHERE shop_id =" — you'll say "WHERE shop_id in the app layer, plus Row-Level Security policies in Postgres as defense-in-depth." That's the answer that gets you hired.

---

# Decision 4: Schema First or API First?

## The fork

Two approaches, both valid:

**Schema-first**: Design the Postgres tables, then build the API to expose them.  
**API-first (contract-first)**: Design the API spec (what the frontend needs), then build the schema to support it.

## My argument for API-first

The frontend is the customer of the API. The API is the customer of the database. If you start with the database, you end up exposing your internal data model to the outside world — table names become endpoints, column names become JSON fields, and every schema change breaks the API.

**Stripe does this.** Their API resources (Customer, PaymentIntent, Subscription) don't map 1:1 to their database tables. The API is a curated, stable surface over internal implementation that can change.

But — and this is the nuance — for a v1 built by one person, the API and the schema are going to be very similar. The distinction matters more at scale. So here's the pragmatic approach:

## ✅ Decision: API contract and schema in parallel, API is the source of truth

1. Write the **OpenAPI 3.1 spec** for the public API (what the storefront frontend calls)
2. Write the **Postgres schema** to support it
3. Where they diverge, the API wins — the schema adapts

If a table has internal columns (like `created_by_admin_user_id`), they don't appear in the API response. The API is a view over the data, not a mirror of it.

---

# Decision 5: The Cart → Checkout → Orders Split

This is the **heart** of the marketplace architecture. This is where Ember is fundamentally different from a single-store like a regular Shopify shop.

## How a single-store checkout works

```
Cart (items) → Checkout → 1 Order → Fulfillment → Shipping
```

Simple. One cart, one order, one shipment.

## How Ember's marketplace checkout works

```
Cart (items from 3 roasters)
    │
    ▼
Checkout (one payment to Ember's platform account)
    │
    ├── Order #1 (Kettle & Stone items) → Fulfillment → Ship from Bengaluru
    ├── Order #2 (Slowpour items)       → Fulfillment → Ship from Mumbai  
    └── Order #3 (Highland items)       → Fulfillment → Ship from Chikmagalur
```

One cart. One payment. **N orders** (one per roaster). N shipments.

## How food delivery platforms do this

### DoorDash / Uber Eats analogy

DoorDash originally only supported one restaurant per order. When they added multi-restaurant carts (DoorDash "DoubleDash"), they had to solve exactly this problem:

- One customer-facing cart
- Multiple restaurant-facing orders
- Each restaurant prepares and fulfills independently
- One charge to the customer
- Split payouts to each restaurant

Their solution: the checkout process **atomically** creates N orders in a single database transaction, then the payment is captured once and the platform handles splitting payouts to vendors.

The key architectural insight from food delivery: the UI presents a "unified" cart experience, but **the backend maintains separate order objects for each merchant**. Tax calculations, promotions, and inventory remain isolated per vendor. A "synchronization service" or "batch ID" links individual vendor order IDs under a single customer-facing checkout.

### Razorpay Route / Stripe Connect — The payment split

This is how marketplace payments actually work:

**[Razorpay Route](https://razorpay.com/docs/payments/route/) (India)**:
```
Customer pays ₹2,400 to Ember's Razorpay account
    │
    Razorpay Route API splits:
    ├── ₹650 → Kettle & Stone's linked account (minus platform fee)
    ├── ₹680 → Slowpour's linked account (minus platform fee)
    └── ₹480 → Highland's linked account (minus platform fee)
    └── ₹590 → Ember platform (commission + shipping fees)
```

> Razorpay Route: Vendors are onboarded as "Linked Accounts." Customer pays the platform → Route API creates transfers to Linked Accounts. You get settlement control (hold funds for a custom period for cancellations/refunds) and automated reversals if a refund is needed.
>
> — [Razorpay Route Documentation](https://razorpay.com/docs/payments/route/)

**[Stripe Connect](https://stripe.com/docs/connect) (Global)** uses three charge models:
1. **Destination Charges** — one-to-one (platform → one seller). Simple but can't split.
2. **Separate Charges and Transfers** — charge customer first, then create separate `Transfer` API calls to multiple connected accounts. **This is the one for multi-vendor carts.**
3. **Direct Charges** — customer pays connected account directly; platform takes a fee.

For Ember (India-focused), **Razorpay Route** is the natural choice. But we design our payment module with an abstraction layer so we can swap providers later.

**For v1**, we can simplify: Ember collects the full payment, and payouts to roasters happen manually (bank transfer) or via Razorpay Route. The important thing is that our data model supports the split from day one.

## The schema for this

```sql
-- The customer's bag (ephemeral, pre-checkout)
CREATE TABLE carts (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id),          -- NULL for guest carts
    session_id  TEXT,                                 -- for guest carts
    created_at  TIMESTAMPTZ DEFAULT now(),
    updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE cart_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id     UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    variant_id  UUID NOT NULL REFERENCES variants(id),
    quantity    INT NOT NULL CHECK (quantity > 0),
    -- No shop_id here — we derive it through variant → product → shop
    UNIQUE (cart_id, variant_id)
);

-- The checkout event (one per customer action)
CREATE TABLE checkouts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id         UUID NOT NULL REFERENCES carts(id),
    user_id         UUID REFERENCES users(id),
    payment_id      TEXT,                            -- Razorpay payment ID
    payment_status  TEXT DEFAULT 'pending',           -- pending, captured, failed
    subtotal        INT NOT NULL,                     -- in paise (₹1 = 100 paise)
    shipping_total  INT NOT NULL,
    total           INT NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- Per-shop orders (N orders per checkout)
CREATE TABLE orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    checkout_id     UUID NOT NULL REFERENCES checkouts(id),
    shop_id         UUID NOT NULL REFERENCES shops(id),
    order_number    TEXT NOT NULL UNIQUE,              -- human-readable: EMB-KS-000042
    status          TEXT DEFAULT 'confirmed',          -- confirmed, processing, shipped, delivered
    subtotal        INT NOT NULL,
    shipping        INT NOT NULL,
    total           INT NOT NULL,
    -- Fulfillment
    tracking_number TEXT,
    tracking_url    TEXT,
    shipped_at      TIMESTAMPTZ,
    delivered_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE order_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id  UUID NOT NULL REFERENCES variants(id),
    product_name TEXT NOT NULL,     -- snapshot (product name at time of order)
    variant_name TEXT NOT NULL,     -- snapshot (e.g., "250g, Whole bean")
    unit_price  INT NOT NULL,      -- snapshot (in paise)
    quantity    INT NOT NULL,
    total       INT NOT NULL
);
```

**The snapshots in order_items are critical.** When a roaster changes a product's price or name, historical orders must still show what the customer actually paid. Never reference `products.price` from an order — copy it at checkout time.

> **Hey Dinesh** — this "snapshot at checkout" pattern is something that separates junior schema designs from senior ones. In interviews, if they ask about e-commerce data modeling and you mention "we snapshot product data into the order line because prices change," that's an instant credibility boost.

---

# Decision 6: Authentication & Shop Isolation Boundary

## Two completely different auth contexts

Ember has two "sides":

1. **Public storefront** (customer): Browse, add to cart, checkout
2. **Roaster admin** (merchant): Manage products, view orders, update fulfillment

These need different auth strategies.

### Customer auth (storefront)

For v1: **Guest checkout only** (no account required) + optional account with JWT.

Why guest checkout first? Because forcing account creation before purchase is the #1 cart-abandonment cause in e-commerce. Amazon's "Continue as Guest" exists for a reason.

```
Guest: session_id cookie → links to cart → checkout with email
User:  JWT (httpOnly cookie) → links to user → links to cart
```

### Roaster admin auth

JWT with `shop_id` claim. The middleware extracts the shop_id and sets it for both application-level and RLS-level filtering.

```go
// Middleware for roaster admin routes
func ShopAuthMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        claims := extractJWT(r) // from httpOnly cookie
        shopID := claims.ShopID
        
        // Set for Go-level filtering
        ctx := context.WithValue(r.Context(), "shop_id", shopID)
        
        // Set for Postgres RLS
        db.ExecContext(ctx, "SET LOCAL app.current_shop_id = $1", shopID)
        
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}
```

**The isolation boundary**: A roaster admin can ONLY:
- See/edit products WHERE `shop_id = their shop`
- See orders WHERE `shop_id = their shop`
- See revenue WHERE `shop_id = their shop`

They cannot see other roasters' data, pricing, or order volumes. This is enforced at both the application layer AND the database layer (RLS).

---

# Decision 7: What to Build First (The Vertical Slice)

## Not the whole thing. A vertical slice.

A common mistake: build all the database tables, then all the API endpoints, then the frontend. This means you don't have anything working for weeks.

Instead: **pick one user flow and build it end-to-end.**

### The first vertical slice: "Browse → Product → Add to Cart"

This single flow touches:
- `shops` table + seed data
- `products` table + `variants` table + seed data
- `GET /api/v1/products` (list, with filters)
- `GET /api/v1/products/:id` (detail)
- `POST /api/v1/cart/items` (add to cart)
- `GET /api/v1/cart` (view cart, grouped by shop)

That's: schema design, API design, Go HTTP handlers, repository pattern, database queries, cart logic, and shipping calculation. All in one working flow you can demo.

The second slice: "Checkout → Order split → Order confirmation"
The third slice: "Roaster admin → View orders → Mark shipped"

Each slice is demoable. Each slice teaches you something new.

---

# Decision 8: Go Libraries & Framework

## The debate: Standard library vs Chi vs Gin vs Echo vs Fiber

```
Brain A: "Gin has the most GitHub stars. Most tutorials use it."

Brain B: "Stars don't mean good. Gin uses a custom Context that doesn't 
         compose with Go's standard context.Context. It also does weird 
         things with binding/validation that fight Go's type system."

Brain A: "What about Fiber? It claims to be the fastest."

Brain B: "Fiber uses fasthttp instead of net/http. That means none of 
         the standard library middleware works with it. You're locking 
         yourself into a non-standard ecosystem. The Go team explicitly 
         recommends against fasthttp for most use cases."

Brain A: "So... standard library only? That seems hardcore."

Brain B: "Go 1.22+ added method-based routing to net/http.ServeMux:
         mux.HandleFunc('GET /products/{id}', handler)
         
         That covers 80% of what you need. For the remaining 20% 
         (middleware chaining, route groups), chi is literally just 
         a thin wrapper around net/http. It uses standard 
         http.Handler and context.Context. Nothing custom."
```

## ✅ Decision: `chi` router + standard library everything else

| Concern | Library | Why |
|---|---|---|
| **Router** | `go-chi/chi` | Standard http.Handler compatible, route groups, middleware |
| **Database** | `jackc/pgx` | Fastest Postgres driver for Go, native types, connection pooling |
| **Migrations** | `pressly/goose` | SQL-based migrations, no ORM magic |
| **Auth/JWT** | `golang-jwt/jwt` | Standard, well-maintained |
| **Config** | `caarlos0/env` | Reads from env vars (12-factor) |
| **Validation** | `go-playground/validator` | Struct tag validation |
| **Logging** | `log/slog` (stdlib) | Structured logging, built into Go 1.21+ |
| **Testing** | `testing` (stdlib) + `stretchr/testify` | Standard + better assertions |

**No ORM.** We write SQL. Here's why:

> ORMs hide the most important thing about your application: the queries. When your product page is slow, you need to see the SQL to fix it. With an ORM, you're debugging generated SQL. With raw SQL (via `pgx` or `sqlc`), you wrote the query — you know exactly what it does.

Actually, one thing to consider: **`sqlc`** — it generates type-safe Go code from SQL queries. You write the SQL, it generates the Go structs and functions. Best of both worlds: you see the SQL, but you get type safety.

```sql
-- query.sql (you write this)
-- name: GetProductsByShop :many
SELECT p.*, s.name as shop_name 
FROM products p 
JOIN shops s ON s.id = p.shop_id
WHERE p.shop_id = $1 AND p.active = true
ORDER BY p.created_at DESC;
```

```go
// generated by sqlc (you don't write this)
func (q *Queries) GetProductsByShop(ctx context.Context, shopID uuid.UUID) ([]GetProductsByShopRow, error) {
    // ...
}
```

> **Hey Dinesh** — `sqlc` is a flex. You write raw SQL (shows you understand databases), but the generated Go code gives you compile-time type safety. If a column name changes in the schema, the generated code won't compile. It catches bugs before they ship. This is the kind of tooling choice that makes senior devs nod.

---

# Decision 9: Money — Paise, Not Rupees

Small but critical: **never store money as floating point.**

```go
// ❌ WRONG — floating point arithmetic
price := 6.50 // ₹6.50
total := price * 3 // might be 19.500000000000004

// ✅ RIGHT — integer paise
price := 650 // 650 paise = ₹6.50
total := price * 3 // exactly 1950 paise = ₹19.50
```

Every monetary value in the database is stored as `INT` in **paise** (1 rupee = 100 paise). The frontend converts to rupees for display. This is how Stripe stores everything in cents, Razorpay in paise.

---

# Decision 10: What This Project Teaches (The Hidden Curriculum)

| What You're Building | What You're Actually Learning |
|---|---|
| Shop/product schema with foreign keys | **Relational data modeling**, normalization |
| Cart grouping by shop_id | **Hash maps**, grouping algorithms |
| Checkout → N orders split | **Database transactions**, atomicity, ACID |
| Per-shop shipping thresholds | **Business logic isolation**, strategy pattern |
| Row-Level Security | **Multi-tenant security**, defense-in-depth |
| OpenAPI spec → generated code | **Contract-first design**, code generation |
| Order snapshots | **Event sourcing** concepts, immutable records |
| JWT with shop_id claims | **AuthZ vs AuthN**, middleware chains |
| `sqlc` query generation | **The gap between ORM and raw SQL** |
| Razorpay payment integration | **Third-party API integration**, webhooks, idempotency |
| Cursor-based pagination | **Why offset pagination breaks at scale** |
| `slog` structured logging | **Observability**, debugging production systems |

This is not a CRUD app. This is a **marketplace with multi-tenant isolation, cross-vendor cart splitting, payment fan-out, and per-vendor fulfillment**. That sentence alone is a LinkedIn post.

---

# What's Next — Questions for You, Dinesh

Before I write the first line of Go, I need you to think about these:

1. **The API spec or the schema — which excites you more?** Both need to happen, but which one do you want to get your hands dirty with first? (I lean API-first, but if you want to feel the tables in Postgres, that's valid too.)

2. **Auth provider**: Roll our own JWT auth (more learning, more risk) or use something like Clerk/Auth0/Supabase Auth (faster, less to maintain)? My take: roll our own for v1, because the auth middleware + RLS integration is where the learning lives. But I want your call.

3. **Frontend**: Keep it for later and test with curl/Postman? Or build a minimal Next.js frontend alongside the API? (I suggest curl-first — get the API right, then put a face on it.)

4. **Deployment target**: Just local Docker for now? Or do you want to deploy to a VPS (Railway/Render/DigitalOcean) early so you have a live URL to flex?

5. **The roaster lineup**: Keep the 4 roasters from the prototype (Kettle & Stone, Slowpour, Drift, Highland)? Or change them? These become your seed data.

---

> *"The best architectures emerge from conversations, not from ivory-tower diagrams."*  
> — Me, right now, probably quoting someone smarter

Pick your answers and we start coding. The first commit is the hardest — after that, the streak takes over.
