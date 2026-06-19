# Task 6: Cart — Cross-Shop Add, Update, Remove + Shop Grouping

> **Assigned to**: Dinesh  
> **Status**: 🟡 Assigned  
> **Estimated time**: 3–4 hours  
> **Depends on**: Task 4 (merged ✅)

---

## What you're building

The cart is the **heart of the marketplace**. A customer adds coffees from 3 different roasters, and the cart groups them by shop, calculates per-shop subtotals and shipping, and shows a unified total.

```bash
# Add a Yirgacheffe 250g to cart
$ curl -X POST localhost:8080/api/v1/cart/items \
  -H "Content-Type: application/json" \
  -d '{"variant_id": "<yirg-250g-uuid>", "quantity": 1}'

# Add a Sidamo Natural from a different shop
$ curl -X POST localhost:8080/api/v1/cart/items \
  -H "Content-Type: application/json" \
  -d '{"variant_id": "<sidamo-250g-uuid>", "quantity": 2}'

# View cart — grouped by shop!
$ curl localhost:8080/api/v1/cart
{
  "data": {
    "id": "cart_abc123",
    "shop_groups": [
      {
        "shop": {"slug": "kettle", "name": "Kettle & Stone", ...},
        "items": [
          {"product_name": "Yirgacheffe", "variant": {"size": "250g", ...}, "quantity": 1, "line_total": 65000}
        ],
        "subtotal": 65000,
        "shipping": 6000
      },
      {
        "shop": {"slug": "slowpour", "name": "Slowpour", ...},
        "items": [
          {"product_name": "Sidamo Natural", "variant": {"size": "250g", ...}, "quantity": 2, "line_total": 136000}
        ],
        "subtotal": 136000,
        "shipping": 0
      }
    ],
    "totals": {
      "subtotal": 201000,
      "shipping": 6000,
      "total": 207000,
      "shop_count": 2
    }
  }
}

# Update quantity
$ curl -X PATCH localhost:8080/api/v1/cart/items/<item-id> \
  -H "Content-Type: application/json" \
  -d '{"quantity": 3}'

# Remove item
$ curl -X DELETE localhost:8080/api/v1/cart/items/<item-id>
```

---

## Why this is harder than products

Products are **read-only**. The cart is **read-write with state**:

1. **Identity without auth**: Who does this cart belong to? We don't have login yet. We need sessions.
2. **Write operations**: POST (add), PATCH (update), DELETE (remove) — not just GET.
3. **Business logic**: Grouping by shop, calculating shipping per shop (free if above threshold), totals.
4. **Data integrity**: What if the variant doesn't exist? What if it's out of stock? What if the quantity is 0?

This is where the **service layer** enters. Remember from Task 3 review: "handler → repository is fine when there's no business logic." The cart HAS business logic (grouping, pricing, validation). So now we add the service.

---

## New Concept: Session-Based Cart (No Auth Yet)

We don't have user login. But we need to know whose cart is whose. Solution: **a session token stored in a cookie**.

```
First request → server generates a random token → stores it in a cookie
Future requests → browser sends the cookie → server looks up the cart
```

```go
// Generate a session token
token := uuid.New().String()

// Set as httpOnly cookie (browser stores it, JS can't read it)
http.SetCookie(w, &http.Cookie{
    Name:     "ember_session",
    Value:    token,
    Path:     "/",
    HttpOnly: true,              // JS can't access — prevents XSS stealing it
    SameSite: http.SameSiteLaxMode,
    MaxAge:   60 * 60 * 24 * 30, // 30 days
})

// Read session from incoming request
cookie, err := r.Cookie("ember_session")
sessionToken := cookie.Value
```

### Why a cookie, not a header?

- Cookies are **automatic** — the browser sends them on every request without frontend code
- `httpOnly` prevents JavaScript from reading the cookie — protection against XSS attacks
- When we add auth later, the session token gets linked to a user account

### The cart flow

```
1. Customer visits site → no cookie exists
2. Customer adds first item → POST /cart/items
3. Server: no session cookie? Create one. Create a cart row linked to it.
4. Server: set cookie in response
5. Customer adds second item → POST /cart/items
6. Server: session cookie exists → find the cart → add item
7. Customer comes back tomorrow → cookie still there → same cart
```

---

## New Concept: Reading JSON Request Bodies

Until now, all our endpoints were GET (no request body). Cart has POST and PATCH with JSON bodies:

```go
// Define the expected request shape
type addToCartRequest struct {
    VariantID string `json:"variant_id"`
    Quantity  int    `json:"quantity"`
}

func (h *CartHandler) AddItem(w http.ResponseWriter, r *http.Request) {
    // Decode the JSON body into the struct
    var req addToCartRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        writeError(w, http.StatusBadRequest, "invalid_body", "invalid JSON")
        return
    }
    
    // Validate
    if req.VariantID == "" {
        writeError(w, http.StatusBadRequest, "validation_error", "variant_id is required")
        return
    }
    if req.Quantity <= 0 {
        writeError(w, http.StatusBadRequest, "validation_error", "quantity must be greater than 0")
        return
    }
    
    // ... proceed
}
```

`json.NewDecoder(r.Body).Decode(&req)` reads the HTTP body stream and unmarshals it into the struct. If the JSON doesn't match the struct fields, non-matching fields are silently ignored (Go is lenient by default).

---

## New Concept: The Service Layer (finally)

```
handler → service → repository → database
  HTTP      Logic     SQL          Postgres
```

The cart service orchestrates:
- Validate that the variant exists and is active
- Check if the item is already in the cart (increment quantity, not duplicate)
- Calculate per-shop subtotals and shipping
- Group items by shop for the response

```go
// internal/service/cart.go

type CartService struct {
    cartRepo    repository.CartRepository
    variantRepo repository.VariantRepository  // to validate variant exists
}

func (s *CartService) AddItem(ctx context.Context, sessionToken string, variantID string, quantity int) (*model.Cart, error) {
    // 1. Get or create cart for this session
    // 2. Validate variant exists and is active
    // 3. Check if variant already in cart → update quantity, not duplicate
    // 4. Insert/update cart item
    // 5. Load and return the full cart (grouped by shop)
}
```

---

## Schema: New migration for cart tables

Create `migrations/20260618000001_create_cart.sql`:

```sql
-- +goose Up
CREATE TABLE carts (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_token TEXT NOT NULL UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_carts_session ON carts(session_token);

CREATE TABLE cart_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id     UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    variant_id  UUID NOT NULL REFERENCES variants(id),
    quantity    INT  NOT NULL DEFAULT 1 CHECK (quantity > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- A cart can only have one entry per variant
    UNIQUE (cart_id, variant_id)
);
```

The `UNIQUE (cart_id, variant_id)` constraint prevents duplicate variants in the same cart at the database level. If someone tries to add the same variant twice, we catch the conflict and increment quantity instead.

---

## Directory structure

```
internal/
├── model/
│   ├── shop.go
│   ├── product.go
│   └── cart.go              ← NEW
├── repository/
│   ├── shop.go / shop_postgres.go
│   ├── product.go / product_postgres.go
│   └── cart.go / cart_postgres.go      ← NEW
├── service/
│   └── cart.go              ← NEW (first service!)
└── handler/
    ├── shop.go
    ├── product.go
    ├── cart.go              ← NEW
    ├── response.go
    └── middleware.go        ← NEW (session middleware)
```

---

## Part A: Cart Model — `internal/model/cart.go`

```go
package model

type Cart struct {
    ID         string      `json:"id"`
    ShopGroups []ShopGroup `json:"shop_groups"`
    Totals     CartTotals  `json:"totals"`
}

type ShopGroup struct {
    Shop     ShopSummary `json:"shop"`
    Items    []CartItem  `json:"items"`
    Subtotal int         `json:"subtotal"` // sum of line_totals
    Shipping int         `json:"shipping"` // 0 if over free threshold
}

type CartItem struct {
    ID          string  `json:"id"`
    ProductName string  `json:"product_name"`
    ProductSlug string  `json:"product_slug"`
    Variant     Variant `json:"variant"`
    Quantity    int     `json:"quantity"`
    LineTotal   int     `json:"line_total"` // variant.price * quantity
}

type CartTotals struct {
    Subtotal  int `json:"subtotal"`
    Shipping  int `json:"shipping"`
    Total     int `json:"total"`
    ShopCount int `json:"shop_count"`
}
```

Notice: the `Cart` model is NOT a flat database table. It's an **assembled response** — we query cart_items, JOIN with variants/products/shops, then GROUP and CALCULATE in Go code. The model represents the API response shape, not the database shape.

---

## Part B: Cart Repository — `internal/repository/cart.go`

The repository handles the raw database operations. It does NOT group by shop or calculate totals — that's the service's job.

```go
type CartRepository interface {
    // GetOrCreateBySession finds or creates a cart for a session token
    GetOrCreateBySession(ctx context.Context, sessionToken string) (cartID string, err error)

    // AddItem inserts a cart item or increments quantity if the variant already exists
    // Returns the cart item ID
    AddItem(ctx context.Context, cartID string, variantID string, quantity int) (string, error)

    // UpdateItemQuantity updates the quantity of a specific cart item
    UpdateItemQuantity(ctx context.Context, itemID string, quantity int) error

    // RemoveItem deletes a cart item
    RemoveItem(ctx context.Context, itemID string) error

    // GetCartItems returns all items in a cart with product and shop info (for assembly)
    GetCartItems(ctx context.Context, cartID string) ([]CartItemRow, error)
}

// CartItemRow is the raw database row — flat, not grouped
type CartItemRow struct {
    ItemID      string
    VariantID   string
    Size        string
    Grind       string
    Price       int
    Quantity    int
    ProductName string
    ProductSlug string
    ShopSlug    string
    ShopName    string
    AccentColor string
    FreeShippingThreshold int
    FlatShippingRate      int
}
```

### New Concept: `INSERT ... ON CONFLICT` (Upsert)

When adding an item that already exists in the cart, we want to **increment** the quantity, not fail:

```sql
INSERT INTO cart_items (cart_id, variant_id, quantity)
VALUES ($1, $2, $3)
ON CONFLICT (cart_id, variant_id) 
DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity,
              updated_at = now()
RETURNING id;
```

This is called an **upsert** (update-or-insert). If the `(cart_id, variant_id)` pair already exists (CONFLICT on our UNIQUE constraint), it updates instead of inserting. `EXCLUDED.quantity` refers to the value we tried to insert (the new quantity to add).

This is one SQL statement instead of "SELECT to check, then INSERT or UPDATE" — which would have a race condition (two requests check simultaneously, both see "not exists", both insert → duplicate).

### The `GetCartItems` query (the big JOIN)

```sql
SELECT ci.id, ci.variant_id, v.size, v.grind, v.price, ci.quantity,
       p.name, p.slug,
       s.slug, s.name, s.accent_color,
       s.free_shipping_threshold, s.flat_shipping_rate
FROM cart_items ci
JOIN variants v ON v.id = ci.variant_id
JOIN products p ON p.id = v.product_id
JOIN shops s ON s.id = p.shop_id
WHERE ci.cart_id = $1
ORDER BY s.name, p.name
```

Four JOINs! `cart_items → variants → products → shops`. This gives us everything we need to assemble the grouped response.

The `ORDER BY s.name, p.name` sorts by shop first (for grouping), then by product name within each shop.

---

## Part C: Cart Service — `internal/service/cart.go` (the brains)

The service does the **business logic** that doesn't belong in the handler or the repository:

```go
type CartService struct {
    cartRepo repository.CartRepository
}

func NewCartService(cartRepo repository.CartRepository) *CartService {
    return &CartService{cartRepo: cartRepo}
}
```

### The `GetCart` method — grouping by shop

This is the most important logic in the cart. The repository returns flat `CartItemRow` rows. The service groups them by shop and calculates totals:

```go
func (s *CartService) GetCart(ctx context.Context, sessionToken string) (*model.Cart, error) {
    // 1. Get or create the cart
    cartID, err := s.cartRepo.GetOrCreateBySession(ctx, sessionToken)
    if err != nil {
        return nil, err
    }

    // 2. Get flat cart item rows (from the big JOIN)
    rows, err := s.cartRepo.GetCartItems(ctx, cartID)
    if err != nil {
        return nil, err
    }

    // 3. Group by shop
    // Use a map to collect items per shop, then convert to a slice.
    //
    // Why a map? Because the SQL rows are flat:
    //   row1: Kettle, Yirgacheffe, 250g
    //   row2: Kettle, Antigua, 500g
    //   row3: Slowpour, Sidamo, 250g
    //
    // We need to group rows 1+2 under "Kettle" and row 3 under "Slowpour".
    // A map[shopSlug] → ShopGroup lets us append items to the right group.

    shopGroupMap := make(map[string]*model.ShopGroup)
    shopOrder := []string{} // preserve order (maps are unordered in Go)

    for _, row := range rows {
        group, exists := shopGroupMap[row.ShopSlug]
        if !exists {
            group = &model.ShopGroup{
                Shop: model.ShopSummary{
                    Slug:        row.ShopSlug,
                    Name:        row.ShopName,
                    AccentColor: row.AccentColor,
                },
            }
            shopGroupMap[row.ShopSlug] = group
            shopOrder = append(shopOrder, row.ShopSlug)
        }

        lineTotal := row.Price * row.Quantity
        group.Items = append(group.Items, model.CartItem{
            ID:          row.ItemID,
            ProductName: row.ProductName,
            ProductSlug: row.ProductSlug,
            Variant: model.Variant{
                ID:    row.VariantID,
                Size:  row.Size,
                Grind: row.Grind,
                Price: row.Price,
            },
            Quantity:  row.Quantity,
            LineTotal: lineTotal,
        })
        group.Subtotal += lineTotal
    }

    // 4. Calculate shipping per shop
    // Free if subtotal >= threshold, otherwise flat rate
    var shopGroups []model.ShopGroup
    var totalSubtotal, totalShipping int

    for _, slug := range shopOrder {
        group := shopGroupMap[slug]
        // Look up the threshold from the first row of this shop
        // (all rows for the same shop have the same threshold)
        for _, row := range rows {
            if row.ShopSlug == slug {
                if group.Subtotal >= row.FreeShippingThreshold && row.FreeShippingThreshold > 0 {
                    group.Shipping = 0
                } else {
                    group.Shipping = row.FlatShippingRate
                }
                break
            }
        }
        totalSubtotal += group.Subtotal
        totalShipping += group.Shipping
        shopGroups = append(shopGroups, *group)
    }

    // 5. Assemble the final cart
    return &model.Cart{
        ID:         cartID,
        ShopGroups: shopGroups,
        Totals: model.CartTotals{
            Subtotal:  totalSubtotal,
            Shipping:  totalShipping,
            Total:     totalSubtotal + totalShipping,
            ShopCount: len(shopGroups),
        },
    }, nil
}
```

**This is real business logic.** Not CRUD. Not a query wrapper. This is "take flat data, apply business rules, produce a structured result." This is what the service layer is for.

---

## Part D: Session Middleware — `internal/handler/middleware.go`

Instead of reading the cookie in every handler, create a middleware that extracts (or creates) the session and puts it into the request context:

```go
package handler

import (
    "context"
    "net/http"

    "github.com/google/uuid"
)

type contextKey string
const sessionKey contextKey = "session_token"

// SessionMiddleware reads or creates a session cookie, then stores the
// token in the request context for downstream handlers.
func SessionMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        var token string

        cookie, err := r.Cookie("ember_session")
        if err != nil || cookie.Value == "" {
            // No session cookie — create one
            token = uuid.New().String()
            http.SetCookie(w, &http.Cookie{
                Name:     "ember_session",
                Value:    token,
                Path:     "/",
                HttpOnly: true,
                SameSite: http.SameSiteLaxMode,
                MaxAge:   60 * 60 * 24 * 30, // 30 days
            })
        } else {
            token = cookie.Value
        }

        // Store in context so handlers can access it
        ctx := context.WithValue(r.Context(), sessionKey, token)
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}

// GetSessionToken retrieves the session token from the request context
func GetSessionToken(ctx context.Context) string {
    token, _ := ctx.Value(sessionKey).(string)
    return token
}
```

### New Concept: `context.WithValue` — Request-Scoped Data

Context has a `Value` method for carrying request-scoped data. The session token is per-request, so it belongs in the context:

```go
// Store:
ctx := context.WithValue(r.Context(), sessionKey, token)

// Retrieve (in a handler):
token := handler.GetSessionToken(r.Context())
```

**Use context values sparingly.** They're untyped (`interface{}`) so there's no compile-time safety. Good uses: session tokens, request IDs, user claims. Bad uses: database connections, config (those should be injected via structs).

The `contextKey` type prevents collisions — two packages can't accidentally use the same string key because the type is different.

### Wire the middleware in main.go

```go
r.Route("/api/v1", func(r chi.Router) {
    r.Use(handler.SessionMiddleware) // ← applies to all /api/v1 routes

    // Shops
    r.Get("/shops", shopHandler.List)
    // ... existing routes ...

    // Cart
    r.Get("/cart", cartHandler.GetCart)
    r.Post("/cart/items", cartHandler.AddItem)
    r.Patch("/cart/items/{itemID}", cartHandler.UpdateItem)
    r.Delete("/cart/items/{itemID}", cartHandler.RemoveItem)
})
```

---

## Part E: Cart Handler — `internal/handler/cart.go`

```go
type CartHandler struct {
    service *service.CartService
}

func NewCartHandler(service *service.CartService) *CartHandler {
    return &CartHandler{service: service}
}

func (h *CartHandler) GetCart(w http.ResponseWriter, r *http.Request) {
    token := GetSessionToken(r.Context())
    cart, err := h.service.GetCart(r.Context(), token)
    // ... error handling, writeJSON ...
}

func (h *CartHandler) AddItem(w http.ResponseWriter, r *http.Request) {
    token := GetSessionToken(r.Context())
    
    var req addToCartRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        writeError(w, 400, "invalid_body", "invalid JSON")
        return
    }
    // validate req...
    
    cart, err := h.service.AddItem(r.Context(), token, req.VariantID, req.Quantity)
    // ... return updated cart ...
}
```

Notice: the handler calls the **service**, not the repository. The handler's job is: parse HTTP → call service → write HTTP. The service's job is: validate → orchestrate repos → apply business rules.

---

## Dependencies to install

```bash
go get github.com/google/uuid
```

---

## Your checklist

- [ ] Create migration `migrations/20260618000001_create_cart.sql` (carts + cart_items tables)
- [ ] Run `goose up`
- [ ] Create `internal/model/cart.go` with Cart, ShopGroup, CartItem, CartTotals
- [ ] Create `internal/repository/cart.go` with CartRepository interface + CartItemRow
- [ ] Create `internal/repository/cart_postgres.go` with:
  - `GetOrCreateBySession` — find cart by session token or create new
  - `AddItem` — INSERT ON CONFLICT (upsert)
  - `UpdateItemQuantity` — UPDATE with quantity check
  - `RemoveItem` — DELETE
  - `GetCartItems` — the 4-table JOIN query
- [ ] Create `internal/service/cart.go` with:
  - `GetCart` — get items, group by shop, calculate shipping + totals
  - `AddItem` — validate variant exists, call repo, return full cart
  - `UpdateItem` — validate, update quantity, return full cart
  - `RemoveItem` — remove, return full cart
- [ ] Create `internal/handler/middleware.go` with SessionMiddleware
- [ ] Create `internal/handler/cart.go` with handlers for all 4 endpoints
- [ ] Wire everything in main.go (middleware + routes)
- [ ] Test with curl:
  - `POST /cart/items` with a variant ID → check Set-Cookie header in response
  - `GET /cart` with the cookie → see grouped cart
  - Add items from 2 different shops → verify shop_groups
  - Test shipping: add items below threshold → shipping shows, add more → shipping becomes 0
  - `PATCH /cart/items/{id}` → quantity updates
  - `DELETE /cart/items/{id}` → item removed
  - `GET /cart` on empty cart → empty shop_groups array, totals all 0

---

## What I'll review

1. **Session middleware**: Cookie is httpOnly, SameSite, 30-day expiry?
2. **Upsert**: `ON CONFLICT DO UPDATE` for duplicate variant adds?
3. **Service layer**: Is grouping + shipping calc in service, not handler?
4. **Handler → Service → Repository**: Handler doesn't touch the pool directly?
5. **Shipping logic**: Free if subtotal >= threshold AND threshold > 0?
6. **Empty cart**: Returns valid JSON (empty arrays, 0 totals), not null/error?
7. **Validation**: VariantID required, quantity > 0, valid JSON body?
8. **Context values**: Session token in context via middleware, not parsed in each handler?

This is the biggest task yet. The cart is where you earn your marketplace stripes. Take your time. Ping me when done.
