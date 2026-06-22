# Task 1: Bootstrap the Go Project + Health Check

> **Assigned to**: Dinesh  
> **Status**: 🟡 Assigned  
> **Branch**: `task-01/project-setup`  
> **Estimated time**: 1.5–2 hours  
> **Depends on**: Nothing (this is day one)

---

## What you're building

A Go HTTP server that starts, listens on port 8080, responds to `GET /healthz` with a JSON body, and shuts down gracefully when you press Ctrl+C.

That's it. Nothing else. No database, no products, no cart. Just a server that proves your project skeleton works.

## Why this matters

Every production Go service in the world — from Uber's trip service to Cloudflare's edge workers — has this exact foundation:

1. A `main.go` that wires dependencies and starts the server
2. A health check endpoint that load balancers / Kubernetes hit to know "is this thing alive?"
3. Graceful shutdown so in-flight requests finish before the process dies

If you get this right, everything else is just adding handlers to a working server. If you get this wrong, you fight your own skeleton for months.

---

## The directory structure you need to create

```
ember/
├── cmd/
│   └── server/
│       └── main.go              ← Entry point. Wires everything, starts server.
├── internal/
│   ├── config/
│   │   └── config.go            ← Reads environment variables into a struct
│   └── handler/
│       └── health.go            ← The /healthz handler
├── api/
│   └── openapi.yaml             ← Already exists (I created this)
├── docs/
│   └── 001-architecture-thinking.md  ← Already exists
├── prototype/
│   └── index.html               ← Already exists
├── go.mod                       ← Created by `go mod init`
└── .gitignore
```

### Why this structure? (The Go convention)

This layout is called the **"Standard Go Project Layout"** (search `golang-standards/project-layout` on GitHub). Not everyone follows it exactly, but the important pieces are:

- **`cmd/`**: Contains the `main` package. Each subdirectory is a separate binary. We have one: `server`. If we ever add a CLI tool or a migration runner, they go in `cmd/migrate/`, `cmd/seed/`, etc.

- **`internal/`**: Go has a **special rule** for this directory. Code inside `internal/` can ONLY be imported by code within the same module. If someone `go get`s your module, they can't import your `internal/` packages. This is **enforced by the Go compiler**, not by convention. It's how we keep our business logic private.

- **`api/`**: API specifications. Our OpenAPI yaml lives here.

---

## New Concept: `context.Context`

You'll see `context.Context` everywhere in Go. Let me explain it before you hit it.

### The problem context solves

Imagine this: a customer sends a request to your server. Your handler calls the database. The database query takes 30 seconds because the table is locked. Meanwhile, the customer gets impatient and closes the browser tab.

**Without context:** Your server doesn't know the customer left. The goroutine keeps running, the database query keeps running, you're wasting resources on a response nobody will ever read.

**With context:** The customer's disconnect cancels the context. The cancellation propagates to the database query, which stops. Resources freed.

### What context actually is

```go
// context.Context is an interface with 4 methods:
type Context interface {
    Deadline() (deadline time.Time, ok bool)  // when should this cancel?
    Done() <-chan struct{}                     // channel that closes when cancelled
    Err() error                               // why was it cancelled?
    Value(key any) any                        // request-scoped data (use sparingly)
}
```

In practice, you almost never implement this interface yourself. You use these constructors:

```go
// A context that never cancels (used as the "root" context)
ctx := context.Background()

// A context that cancels after 5 seconds
ctx, cancel := context.WithTimeout(parentCtx, 5*time.Second)
defer cancel() // ALWAYS defer cancel to prevent leaks

// A context that you cancel manually
ctx, cancel := context.WithCancel(parentCtx)
```

### The rule

**Every function that does I/O (database, HTTP call, file read) should take `context.Context` as its first parameter.** This is not a suggestion — it's the Go convention. Every standard library I/O function follows it:

```go
db.QueryContext(ctx, "SELECT ...")   // ✅
http.NewRequestWithContext(ctx, ...) // ✅
db.Query("SELECT ...")               // ❌ no context = no cancellation
```

In your health handler, you won't use context much yet. But you need to understand it because `http.Request` carries one:

```go
func (h *HealthHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    ctx := r.Context() // this is the request's context
    // if the client disconnects, ctx.Done() closes
}
```

We'll use context heavily when we add database calls in Task 2.

---

## New Concept: `http.Handler` vs `http.HandlerFunc`

Go has an interface for HTTP handlers:

```go
// http.Handler is an interface
type Handler interface {
    ServeHTTP(ResponseWriter, *Request)
}

// http.HandlerFunc is an adapter that lets you use a plain function as a Handler
type HandlerFunc func(ResponseWriter, *Request)
func (f HandlerFunc) ServeHTTP(w ResponseWriter, r *Request) { f(w, r) }
```

**Translation:** If you have a struct with a `ServeHTTP` method, it's a Handler. If you have a standalone function with the right signature, wrap it with `HandlerFunc` and it's also a Handler.

For this task, use the **struct approach** for the health handler — it's more explicit and will let us inject dependencies later:

```go
type HealthHandler struct {
    startTime time.Time
    version   string
}

func (h *HealthHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    // write the JSON response here
}
```

---

## New Concept: Graceful Shutdown

When you press Ctrl+C in the terminal, your OS sends a `SIGINT` signal to your process. By default, Go kills the process immediately. But what if a customer is mid-checkout? Their request gets cut off, their payment might go through without an order being created. Bad.

**Graceful shutdown** means:
1. Stop accepting NEW connections
2. Wait for IN-FLIGHT requests to finish (with a timeout)
3. Then exit

Go's `http.Server` has a `Shutdown(ctx)` method that does exactly this. You need to:
1. Listen for OS signals (`os.Signal`)
2. When received, call `server.Shutdown(ctx)` with a timeout context
3. The `Shutdown` call blocks until all active requests complete or the timeout expires

This is ~15 lines of code. Here's the skeleton (you fill in the details):

```go
// Create a channel to receive OS signals
quit := make(chan os.Signal, 1)
signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

// Start server in a goroutine
go func() {
    if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
        log.Fatal(err)
    }
}()

// Block until signal received
<-quit

// Give in-flight requests 10 seconds to complete
ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
server.Shutdown(ctx)
```

**Why a goroutine for ListenAndServe?** Because `ListenAndServe` blocks forever (it's listening for connections). If we call it on the main goroutine, we can never reach the signal-waiting code below it. So we run it in a goroutine and let the main goroutine wait for the shutdown signal.

---

## New Concept: `chi` Router

`chi` is a lightweight router that's compatible with Go's standard `net/http`. Install it:

```bash
go get github.com/go-chi/chi/v5
```

Basic usage:

```go
r := chi.NewRouter()

// Middleware (applied to all routes)
r.Use(middleware.Logger)     // logs every request
r.Use(middleware.Recoverer)  // recovers from panics, returns 500 instead of crashing

// Routes
r.Get("/healthz", healthHandler.ServeHTTP)
r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", shopsHandler.List)       // future
    r.Get("/shops/{slug}", shopsHandler.Get) // future
})
```

`chi` is nice because:
- It uses standard `http.Handler` (not a custom context like Gin)
- Route groups with `r.Route()` let you nest paths
- URL parameters with `chi.URLParam(r, "slug")`
- Middleware is just `func(http.Handler) http.Handler` (standard Go pattern)

For this task, you only need the router with `/healthz`. We'll add route groups in Task 2.

---

## What the health endpoint should return

```
GET /healthz

Response 200:
{
  "status": "ok",
  "version": "0.1.0",
  "uptime_seconds": 42
}
```

`uptime_seconds` is computed from `time.Since(startTime).Seconds()`. This is useful for debugging — if you see uptime_seconds = 3 in production, your server just restarted (probably crashed).

---

## Your checklist

- [ ] Initialize the Go module: `go mod init github.com/dinesh/ember`
- [ ] Create the directory structure shown above
- [ ] Create `.gitignore` (include `.env`, binary outputs, IDE files)
- [ ] Create `internal/config/config.go`:
  - Define a `Config` struct with fields: `Port` (string, default "8080"), `Env` (string, default "development"), `Version` (string, default "0.1.0")
  - Write a `Load()` function that reads from environment variables with fallback defaults
  - Use `os.Getenv()` for now (no external library needed for 3 fields)
- [ ] Create `internal/handler/health.go`:
  - Define `HealthHandler` struct with `startTime` and `version`
  - Implement `ServeHTTP` that returns the JSON health response
  - Use `encoding/json` to marshal the response (don't write JSON strings manually)
  - Set `Content-Type: application/json` header
- [ ] Create `cmd/server/main.go`:
  - Load config
  - Create chi router with `middleware.Logger` and `middleware.Recoverer`
  - Mount the health handler at `/healthz`
  - Create `http.Server` with the router, address from config, and timeouts:
    - `ReadTimeout: 10s`
    - `WriteTimeout: 10s`
    - `IdleTimeout: 120s`
  - Implement graceful shutdown with signal handling
  - Use `log/slog` for structured logging (not `fmt.Println` or `log.Println`)
- [ ] Run `go mod tidy` to clean up dependencies
- [ ] Test it:
  - `go run cmd/server/main.go` → should print a log saying it's listening
  - `curl http://localhost:8080/healthz` → should return the JSON
  - Ctrl+C → should print "shutting down..." and exit cleanly (not crash)

---

## `slog` — Structured Logging (Quick intro)

Don't use `fmt.Println` or `log.Println` for logging. Use `log/slog` (built into Go 1.21+):

```go
// Setup (in main.go, before anything else)
slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))

// Usage
slog.Info("server starting", "port", cfg.Port, "env", cfg.Env)
// Output: {"time":"2026-06-16T10:00:00Z","level":"INFO","msg":"server starting","port":"8080","env":"development"}

slog.Error("failed to start", "error", err)
// Output: {"time":"2026-06-16T10:00:00Z","level":"ERROR","msg":"failed to start","error":"bind: address already in use"}
```

Why structured logging? Because in production, your logs go to a system like Grafana Loki, Datadog, or CloudWatch. They need to be **parseable** (JSON), not human-readable (`fmt.Println`). Key-value pairs let you filter and search: "show me all logs where port=8080 and level=ERROR."

---

## What I'll review when you're done

1. **Does it compile and run?** (`go build ./...` should have zero errors)
2. **Does the healthz endpoint return correct JSON?**
3. **Does graceful shutdown work?** (I'll look for proper signal handling)
4. **Code organization**: Is the config in its own package? Is the handler in its own package? No business logic in `main.go`?
5. **Logging**: Are you using `slog`, not `fmt`?
6. **Server timeouts**: Did you set Read/Write/Idle timeouts? (Most beginners forget these — without them, a slow client can hold your server hostage forever)
7. **JSON response**: Are you using `encoding/json`, not string concatenation?

---

## Tips before you start

1. **`go mod init github.com/dinesh/ember`** — use your actual GitHub username. Even if you don't push yet, the module path should be real.
2. **Don't import things you don't use.** Go's compiler will refuse to compile if you have unused imports. This is a feature, not a bug.
3. **`go run cmd/server/main.go`** to run without building. `go build -o ember.exe cmd/server/main.go` to build a binary.
4. **Read the error messages.** Go's compiler errors are famously clear. They tell you exactly what's wrong and on which line.

Go build it. Ping me when you're done and I'll review.
