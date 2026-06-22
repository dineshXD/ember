# Code Review — Task 2: PostgreSQL Connection + Migrations

> **Reviewer**: Senior Dev  
> **Status**: 🟡 Changes Requested (2 bugs, 1 missing item — then merge)  
> **Date**: 17 June 2026

---

## Migrations: ✅ Excellent

Both migration files are clean. Let me call out what you got right:

1. **`roast_level TEXT + CHECK`** — Good decision, and good reasoning ("enums always create problems"). The CHECK constraint gives you DB-level validation without the ALTER TYPE pain. If a new roast level appears (say 'medium-light'), you do one migration: `ALTER TABLE products DROP CONSTRAINT ...; ALTER TABLE products ADD CONSTRAINT ... CHECK (roast_level IN (..., 'medium-light'));`. With ENUM you'd need `ALTER TYPE roast_level ADD VALUE` which can't run inside a transaction. Ugly.

2. **`process` as plain TEXT** — Also correct. Coffee processing methods are evolving (anaerobic fermentation, carbonic maceration, etc.). Constraining this at the DB level would mean a migration every time a roaster invents a new process. Let the application layer validate.

3. **`product_images` table** — Proper table with sort_order and index. Clean.

4. **`compare_at_price INT`** nullable — Correct. NULL = no sale, not 0.

5. **Comments grouping columns** in the shops migration (Images, Contact, Shipping, State) — Nice for readability.

---

## 🔴 Bug #1: `database.go` line 11-12 — Using config before checking error

```go
func NewDatabasePool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
    config, err := pgxpool.ParseConfig(databaseURL)  // err might be non-nil
    config.MaxConns = 25                               // ← accessing config when it might be nil!
    config.MinConns = 5
    config.MaxConnIdleTime = 30 * time.Minute
    config.MaxConnLifetime = 1 * time.Hour

    if err != nil {                                    // ← checking err too late
        return nil, err
    }
```

If `ParseConfig` fails (bad connection string), `config` is `nil`. Then `config.MaxConns = 25` panics with a nil pointer dereference. The error check comes AFTER you've already used the value.

**The Go rule: always check errors immediately after the call that produces them.** No code should touch the return value until you've confirmed `err == nil`.

### Fix

```go
func NewDatabasePool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
    config, err := pgxpool.ParseConfig(databaseURL)
    if err != nil {
        return nil, err    // check FIRST
    }
    
    config.MaxConns = 25   // now safe — config is guaranteed non-nil
    config.MinConns = 5
    config.MaxConnIdleTime = 30 * time.Minute
    config.MaxConnLifetime = 1 * time.Hour
    // ... rest
```

This pattern is so fundamental in Go that it has a name: **"check errors immediately."** You'll see `if err != nil { return }` hundreds of times in any Go codebase. The reason it's always right after the call is exactly this — you must not touch any other return value until you know the error is nil.

---

## 🔴 Bug #2: `database.go` line 24 — Ping error silently ignored

```go
pool.Ping(ctx)      // ← what if this fails? We don't know.
return pool, nil
```

`pool.Ping()` returns an error. You're ignoring it. If the database is unreachable (wrong password, wrong port, Postgres not running), `Ping` fails silently and you return a pool that can't actually talk to the database. Every subsequent query will fail with a confusing error.

### Fix

```go
if err := pool.Ping(ctx); err != nil {
    pool.Close()           // clean up the broken pool
    return nil, fmt.Errorf("database ping failed: %w", err)
}
```

### New Concept: `fmt.Errorf` with `%w` (Error Wrapping)

```go
return nil, fmt.Errorf("database ping failed: %w", err)
```

The `%w` verb **wraps** the original error inside a new error with added context. This lets callers do two things:

```go
// 1. Read a helpful message:
// "database ping failed: dial tcp 127.0.0.1:5432: connect: connection refused"

// 2. Unwrap to check the original error:
if errors.Is(err, someSpecificError) { ... }
```

Without wrapping, you'd return `err` directly and the caller sees "dial tcp 127.0.0.1:5432: connect: connection refused" — no idea WHERE this connection was being made. With wrapping, they see "database ping failed: ..." — instant context.

**Rule: When returning an error from a function, wrap it with context about what you were doing.** Future-you debugging at 2 AM will thank present-you.

---

## 🟡 Missing: Seed data migration

Your `goose status` shows 2 migrations but no seed data. The task asked for a third migration (`20260616000003_seed_data.sql`) that loads the 4 roasters and 10 products.

You'll need this for Task 3 — you can't test `GET /api/v1/shops` if there are no shops in the database.

**Don't block on this** — fix the two bugs above, and you can create the seed migration as part of Task 3. I'll provide the seed SQL in the Task 3 doc.

---

## What you did well

1. **`main.go` wiring is clean.** Pool created after config, `defer pool.Close()`, pool passed to health handler. The dependency flow is clear: config → pool → handler → router → server.

2. **Health handler uses `r.Context()`** for the DB ping, not `context.Background()`. This means if a client disconnects mid-health-check, the ping cancels. Correct.

3. **`db_status` field** in health response — good naming, good degradation (returns 200 with `"db_status": "error"` instead of crashing).

4. **You started a Next.js frontend** (I see the `frontend/` directory). Good initiative — we'll integrate it once the API has real data flowing.

---

## Summary

| # | Severity | File | Issue |
|---|----------|------|-------|
| 1 | 🔴 Bug | database.go:11-12 | Config used before error check — nil pointer panic |
| 2 | 🔴 Bug | database.go:24 | Ping error silently ignored |
| 3 | 🟡 Missing | migrations/ | No seed data (will do in Task 3) |

Fix bugs #1 and #2. Seed data carries forward to Task 3.

---

**Once fixed: Task 2 merges. You'll be at:**
- ✅ Go server with chi + slog + graceful shutdown
- ✅ Postgres with pgxpool connection pooling
- ✅ Schema: shops, categories, products, product_images, variants
- ✅ Health check that verifies database connectivity

That's a real foundation. Task 3 is where the API starts returning actual data.
