# Ember — Task Board

> Last updated: 18 June 2026

## Current Sprint: Foundation + Cart

| # | Task | Status | Concepts Taught |
|---|------|--------|----------------|
| 1 | [Project setup + healthz](file:///d:/agent/ember/docs/tasks/task-01-project-setup.md) | ✅ Merged ([review](file:///d:/agent/ember/docs/tasks/task-01-review.md)) | Go project layout, `context.Context`, `chi` router, graceful shutdown, `slog`, `http.Handler` |
| 2 | [Postgres connection + migrations](file:///d:/agent/ember/docs/tasks/task-02-database.md) | ✅ Merged ([review](file:///d:/agent/ember/docs/tasks/task-02-review.md)) | `pgx`, connection pooling, `goose` migrations, SQL DDL, `defer`, indexes, error wrapping |
| 3 | [Shops API — list + get](file:///d:/agent/ember/docs/tasks/task-03-shops-api.md) | ✅ Merged ([review](file:///d:/agent/ember/docs/tasks/task-03-review.md)) | Repository pattern, interfaces, `rows.Scan`, parameterized queries, `chi.URLParam`, JSON helpers |
| 4 | [Products API — list, detail, storefront](file:///d:/agent/ember/docs/tasks/task-04-products-api.md) | ✅ Merged ([review](file:///d:/agent/ember/docs/tasks/task-04-review.md)) | JOINs, cursor pagination, dynamic filters, struct embedding, nullable columns |
| 5 | Shop storefront endpoint | ✅ Done (built in Task 4 as `ListByShop`) | Scoped queries, reusing List with filters |
| 6 | [Cart — cross-shop system](file:///d:/agent/ember/docs/tasks/task-06-cart.md) | 🟡 In Progress | Sessions, cookies, service layer, upsert, shop grouping, shipping calc, `context.WithValue` |

## Backlog: Hard Mode (the non-CRUD stuff)

| # | Task | Status | Concepts Taught |
|---|------|--------|----------------|
| 7 | Checkout → order split (atomic) | ⬜ | DB transactions, atomicity, snapshot pattern |
| 8 | Stock race condition handling | ⬜ | `SELECT FOR UPDATE`, optimistic locking, concurrency |
| 9 | Payment state machine | ⬜ | FSM, webhooks, idempotency keys, HMAC verification |
| 10 | Background job queue (Postgres-backed) | ⬜ | `FOR UPDATE SKIP LOCKED`, worker pools, goroutines, channels |
| 11 | Build your own search engine | ⬜ | Inverted index, TF-IDF, tokenization, fuzzy matching |
| 12 | LRU cache (in-process) | ⬜ | Doubly-linked list + hashmap, cache invalidation, TTL |
| 13 | Time-decayed ranking ("Most loved") | ⬜ | HN ranking algorithm, materialized views, sliding windows |

## Backlog: Auth & Admin

| # | Task | Status | Concepts Taught |
|---|------|--------|----------------|
| 14 | JWT auth (customer) | ⬜ | JWT structure, httpOnly cookies, middleware chains |
| 15 | Roaster admin panel API | ⬜ | RLS, `shop_id` scoping, role-based access |
| 16 | Roaster order management | ⬜ | Order lifecycle, status transitions |

## Backlog: Deploy

| # | Task | Status | Concepts Taught |
|---|------|--------|----------------|
| 17 | Dockerize | ⬜ | Multi-stage builds, Docker Compose |
| 18 | Nginx + subdomains on VPS | ⬜ | Reverse proxy, SSL with Let's Encrypt, subdomain routing |
| 19 | Deploy to dinesh.engineer | ⬜ | CI/CD, environment variables, production config |

---

## Completed

- ✅ Task 1 — Project setup + healthz
- ✅ Task 2 — Postgres + pgxpool + migrations + seed data
- ✅ Task 3 — Shops API (list + get by slug)
- ✅ Task 4 — Products API (list + detail + storefront + cursor pagination)
- ✅ Task 5 — Shop storefront (done as part of Task 4)
