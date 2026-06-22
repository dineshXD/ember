# Code Review — Task 2+3: Database + Shops API

> **Reviewer**: Senior Dev  
> **Status**: ✅ Task 2 Merged | 🟡 Task 3 — 1 issue, 2 improvements, then merge  
> **Date**: 17 June 2026

---

## Task 2 Bug Fixes: ✅ Both fixed

**database.go** — both bugs resolved:
- ✅ Error check now comes BEFORE config usage (line 12-14)
- ✅ Ping error is checked and pool is cleaned up on failure (line 26-29)
- ✅ Error wrapping with `fmt.Errorf("database ping failed: %w", err)` — nice

**Task 2 is merged.**

---

## Task 3 Review

### What you nailed

1. **File separation is excellent.** Interface in `shop.go`, implementation in `shop_postgres.go`, handler in `handler/shop.go`, response helpers in `response.go`. This is exactly how production Go codebases are organized.

2. **The interface contract is clean:**
   ```go
   type ShopRepository interface {
       List(ctx context.Context) ([]model.Shop, error)
       GetBySlug(ctx context.Context, slug string) (*model.Shop, error)
   }
   ```
   Two methods, both take context, both return (value, error). Idiomatic Go.

3. **Handler depends on interface, not concrete type:**
   ```go
   type ShopHandler struct {
       repo repository.ShopRepository   // ← interface, not *PostgresShopRepository
   }
   ```
   This means you could swap Postgres for SQLite, an in-memory mock, or a gRPC call to another service — and the handler wouldn't change. This is dependency inversion done right.

4. **SQL is clean.** Parameterized queries (`$1`), explicit column selection (no `SELECT *`), `defer rows.Close()`, `rows.Err()` check. All the patterns from the task doc, applied correctly.

5. **Error handling chain is correct:**
   ```go
   if errors.Is(err, pgx.ErrNoRows) {
       writeError(w, 404, "not_found", "shop not found")
       return
   }
   writeError(w, 500, "internal_server_error", err.Error())
   ```
   Check specific error first, then fall through to generic. Good.

6. **Route group:**
   ```go
   r.Route("/api/v1", func(r chi.Router) {
       r.Get("/shops", shopHandler.List)
       r.Get("/shops/{slug}", shopHandler.GetBySlug)
   })
   ```
   Clean grouping. Future endpoints just add lines inside this block.

7. **Seed data is thorough.** 4 shops, 10 products, 30 variants, all with proper subqueries for FK references. The SKU naming convention (KS-YIRG-250-WB) is consistent and readable.

---

## 🟡 Issue #1: Don't expose internal errors to clients

```go
// shop.go line 24
writeError(w, http.StatusInternalServerError, "internal_server_error", err.Error())
```

This returns the raw Go error message to the client. If the database is down, the client sees:

```json
{"error": {"code": "internal_server_error", "message": "dial tcp 127.0.0.1:5432: connect: connection refused"}}
```

That's an **information leak** — the client now knows your database is Postgres, it's on localhost, and it's on port 5432. In a real app, an attacker uses this to map your infrastructure.

### Fix

Log the real error internally, return a generic message to the client:

```go
func (h *ShopHandler) List(w http.ResponseWriter, r *http.Request) {
    shops, err := h.repo.List(r.Context())
    if err != nil {
        slog.Error("failed to list shops", "error", err.Error())    // log internally
        writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")  // generic to client
        return
    }
    // ...
}
```

**Rule**: 4xx errors (client's fault) → tell them what's wrong. 5xx errors (our fault) → log it, tell them "something went wrong." Never leak internals.

---

## 🟢 Improvement #1: GetBySlug response shouldn't have `count: 1`

```go
// shop.go line 44-47
writeJSON(w, http.StatusOK, map[string]interface{}{
    "data":  shop,
    "count": 1,
})
```

For a list endpoint, `data` (array) + `count` makes sense. For a single resource lookup, the convention is to return the object directly — no wrapper:

```go
writeJSON(w, http.StatusOK, shop)
```

Or if you want a consistent envelope:

```go
writeJSON(w, http.StatusOK, map[string]interface{}{
    "data": shop,
})
```

But `"count": 1` on a single object is weird — it implies there might have been 0 or 2. Our OpenAPI spec for `GET /shops/{slug}` returns the Shop object directly, not wrapped in data+count.

---

## 🟢 Improvement #2: Seed data missing `short_description`

The migration adds `short_description TEXT NOT NULL DEFAULT ''` to products, but the seed INSERT doesn't include it. So all products have empty `short_description`. Not a bug (the DEFAULT handles it), but when you build the products endpoint in Task 4, you'll want short descriptions for the card view.

Not blocking — we can add them in a future migration or data update.

---

## Your Java ↔ Go Mental Model

Now let me address what you said, because you're 90% right and the 10% matters:

### What you got right

```
Java                          Go
─────────────────────         ─────────────────────
JpaRepository interface  →    ShopRepository interface
JpaRepository impl (auto) →   PostgresShopRepository (manual SQL)
@Controller               →   ShopHandler
@RequestMapping            →   r.Get("/shops", handler.List)
Application.java           →   main.go (wiring)
```

The big difference you spotted: **Java auto-generates the repository implementation** (Spring Data JPA reads your interface methods like `findBySlug` and writes the SQL for you). In Go, **you write the SQL yourself**. That's deliberate — Go wants you to see and control your queries. No magic, no surprises, full control.

### The routing comparison is spot on

```
Express.js                     Go + chi
──────────────────             ──────────────────
app.get('/shops', handler)  →  r.Get("/shops", handler.List)
app.get('/shops/:slug', h)  →  r.Get("/shops/{slug}", handler.GetBySlug)
req.params.slug             →  chi.URLParam(r, "slug")
```

Both centralize routing outside the handler. Spring Boot's `@GetMapping` on the controller is the odd one out — it couples the route to the handler. Express/Go separate them.

### Where's the Service layer?

You asked: "in Java we have service which calls repository but here we are directly calling repository methods."

Here's the honest answer:

```
Spring Boot:   Controller → Service → Repository → DB
Go (now):      Handler → Repository → DB
```

**You're right that we skipped the service layer. And that's intentional — for now.**

The service layer exists for **business logic that doesn't belong in the handler or the repository**. Examples:

- Handler knows: "parse the HTTP request, write the HTTP response"
- Repository knows: "run this SQL query, return rows"
- Service knows: "when creating a checkout, lock inventory, create N orders, initiate payment, send confirmation email"

For `List` and `GetBySlug`, there IS no business logic. The handler calls the repo, gets data, returns JSON. Adding a service layer here would be a **pass-through** — a function that just calls another function and returns the result. That's ceremony, not engineering.

```go
// This service method adds ZERO value:
func (s *ShopService) List(ctx context.Context) ([]model.Shop, error) {
    return s.repo.List(ctx)  // just forwarding the call
}
```

In Java/Spring Boot, services are always there because the framework expects them. In Go, **you add the service layer WHEN the handler has business logic that's too complex to live in the handler directly**.

We'll add a service when we build the **checkout flow** (Task 8) — because "split cart into N orders, lock inventory, create payment" is real business logic that orchestrates multiple repositories. Until then, handler → repository is cleaner.

**This is a Go philosophy: don't build abstraction layers until you need them. Java pre-builds layers. Go earns them.**

---

## Summary

| # | Severity | File | Issue |
|---|----------|------|-------|
| 1 | 🟡 Fix | handler/shop.go:24,41 | Don't expose `err.Error()` in 500 responses — log it, return generic message |
| 2 | 🟢 Nice | handler/shop.go:44-47 | GetBySlug shouldn't return `count: 1` |
| 3 | 🟢 Nice | seed migration | Missing short_description values (will add later) |

Fix #1 (the error leak), and Tasks 2+3 are both merged.
