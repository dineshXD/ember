# Code Review — Task 1: Project Setup + Health Check

> **Reviewer**: Senior Dev  
> **Status**: 🔴 Changes Requested (7 issues — 3 bugs, 2 design fixes, 2 improvements)  
> **Date**: 16 June 2026

---

First — good work actually sitting down and writing this. 1 hour for your first Go project from scratch is fine. You're not slow. You're learning a new language, a new project layout, and 4 new concepts (`context`, `chi`, `slog`, graceful shutdown) simultaneously. Speed comes from repetition, not talent.

Now let me tear it apart so the next one takes 30 minutes.

---

## 🔴 Bug #1: The compile error you're hitting (the big one)

```go
// main.go line 28
r.Get("/health", handler.NewHealthHandler)
```

This doesn't compile. Here's why:

`chi`'s `r.Get()` expects the second argument to be of type `http.HandlerFunc`, which has this signature:

```go
type HandlerFunc func(http.ResponseWriter, *http.Request)
```

But `handler.NewHealthHandler` has this signature:

```go
func NewHealthHandler(version string) *HealthHandler
```

These don't match at all. You're passing a **constructor** (a function that creates a handler) where chi expects a **handler** (a function that handles requests).

### What you need to do

**Step 1**: Create the handler instance first (call the constructor), then mount it:

```go
// Create the handler instance (call the constructor)
healthHandler := handler.NewHealthHandler(cfg.Version)

// Mount its ServeHTTP method on the route
r.Get("/healthz", healthHandler.ServeHTTP)
```

**Why `healthHandler.ServeHTTP` works**: When you write `healthHandler.ServeHTTP`, Go gives you a **method value** — a function that's already bound to `healthHandler`. Its signature is `func(http.ResponseWriter, *http.Request)`, which matches `http.HandlerFunc`. 

This is called a **method value** in Go. Let me explain because it's an important concept:

```go
// Method value — binds the receiver, resulting function has no receiver
f := healthHandler.ServeHTTP
// f is now: func(http.ResponseWriter, *http.Request)
// Calling f(w, r) is the same as calling healthHandler.ServeHTTP(w, r)

// Method expression — does NOT bind the receiver, you pass it explicitly
f := (*handler.HealthHandler).ServeHTTP
// f is now: func(*handler.HealthHandler, http.ResponseWriter, *http.Request)
// You'd have to call f(healthHandler, w, r)
```

Method values are how Go lets you pass struct methods as function arguments. You'll use this pattern constantly with chi.

---

## 🔴 Bug #2: Timeout values are in nanoseconds, not seconds

```go
// main.go lines 32-34
ReadTimeout:  10,    // ← This is 10 NANOSECONDS, not 10 seconds
WriteTimeout: 10,
IdleTimeout:  120,
```

`http.Server` timeout fields are `time.Duration`, which is internally `int64` nanoseconds. When you write `10`, Go interprets it as 10 nanoseconds (0.00000001 seconds). Your server has essentially zero timeout.

### Fix

```go
ReadTimeout:  10 * time.Second,   // 10 seconds
WriteTimeout: 10 * time.Second,
IdleTimeout:  120 * time.Second,
```

You need to import `"time"` in main.go.

### Why Go does this

`time.Duration` is a named type over `int64`. Go's `time` package defines constants:

```go
const (
    Nanosecond  Duration = 1
    Microsecond          = 1000 * Nanosecond
    Millisecond          = 1000 * Microsecond
    Second               = 1000 * Millisecond
    Minute               = 60 * Second
    Hour                 = 60 * Minute
)
```

So `10 * time.Second` = `10 * 1_000_000_000` = `10_000_000_000` nanoseconds = 10 seconds. This is type-safe — you can't accidentally pass a bare `int` where a `Duration` is expected (except untyped constants like `10` and `120`, which Go auto-converts — that's why it compiled but did the wrong thing).

This is a **classic Go gotcha**. Even experienced devs get burned by this at least once.

---

## 🔴 Bug #3: `context.WithTimeout` also takes Duration, not int

```go
// main.go line 48
ctx, cancel := context.WithTimeout(context.Background(), 10)  // ← 10 nanoseconds!
```

Same bug. Fix:

```go
ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
```

---

## 🟡 Design Fix #1: Config defaults don't work

```go
// config.go
type Config struct {
    Port    string `env:"PORT" default:"8000"`     // ← struct tags do nothing here
    Env     string `env:"ENV" default:"development"`
    Version string `env:"VERSION" default:"0.1.0"`
}

func Load() (*Config, error) {
    return &Config{
        Port:    os.Getenv("PORT"),     // if PORT is not set, this returns ""
        Env:     os.Getenv("ENV"),      // "" 
        Version: os.Getenv("VERSION"), // ""
    }, nil
}
```

Two problems:

**Problem A**: Those struct tags (`env:"PORT" default:"8000"`) are decorative. Go struct tags don't do anything by themselves — they're just metadata that a library can read via reflection. Since you're using plain `os.Getenv()`, no library is reading those tags. They're like putting a "push" sign on a door that doesn't open.

**Problem B**: If the env var isn't set, `os.Getenv` returns `""`. So if you don't set `PORT`, your server tries to listen on `":"` — which is technically all ports. You need fallback defaults.

### Fix — write a helper function

```go
func Load() (*Config, error) {
    return &Config{
        Port:    getEnv("PORT", "8080"),
        Env:     getEnv("ENV", "development"),
        Version: getEnv("VERSION", "0.1.0"),
    }, nil
}

func getEnv(key, fallback string) string {
    if val := os.Getenv(key); val != "" {
        return val
    }
    return fallback
}
```

This `getEnv` helper is a pattern you'll see in every Go project. Simple, no magic, works.

You can keep the struct tags if you want (they document intent), but know they're not functional without a library like `caarlos0/env` reading them.

---

## 🟡 Design Fix #2: Headers and WriteHeader AFTER body is written

```go
// health.go lines 22-28
func (h *HealthHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    json.NewEncoder(w).Encode(map[string]string{...})   // ← writes body
    w.Header().Set("Content-Type", "application/json")   // ← sets header AFTER body
    w.WriteHeader(http.StatusOK)                          // ← sets status AFTER body
}
```

This is a subtle but important HTTP thing. In HTTP, the response order is:

```
1. Status line     (HTTP/1.1 200 OK)
2. Headers         (Content-Type: application/json)
3. Empty line
4. Body            ({"status":"ok",...})
```

Once you start writing the **body**, Go's `ResponseWriter` automatically sends the status (200 by default) and any headers you've set SO FAR. After that, setting headers or calling `WriteHeader` has no effect — the headers are already on the wire.

So in your code:
- `json.NewEncoder(w).Encode(...)` writes the body → triggers sending status 200 + whatever headers are set (none yet!)
- `w.Header().Set(...)` → **too late**, headers already sent. The `Content-Type` won't reach the client.
- `w.WriteHeader(200)` → **too late**, status already sent.

Go actually logs a warning for this: `http: superfluous response.WriteHeader call`

### Fix — set headers first, then write body

```go
func (h *HealthHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusOK)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "status":         "ok",
        "version":        h.version,
        "uptime_seconds": int(time.Since(h.startTime).Seconds()),
    })
}
```

Note: I also changed `map[string]string` to `map[string]interface{}` because `uptime_seconds` should be an integer, not a string. The API spec says `uptime_seconds: integer`. And I used `.Seconds()` to get a number instead of the duration string format.

### A more robust pattern (for future handlers)

Actually, the common Go pattern for JSON handlers is to define a response struct:

```go
type healthResponse struct {
    Status        string `json:"status"`
    Version       string `json:"version"`
    UptimeSeconds int    `json:"uptime_seconds"`
}
```

This is better than `map[string]interface{}` because:
1. The struct tags control the JSON field names (explicit, not surprising)
2. The compiler catches typos (misspell a field name → compile error)
3. It documents the response shape right in the code
4. `json:"uptime_seconds"` converts Go's `UptimeSeconds` (PascalCase) to JSON's `uptime_seconds` (snake_case)

Your call whether to use a struct or a map for now. Both work. But as we add more endpoints, structs will keep you sane.

---

## 🟢 Improvement #1: Missing `http.ErrServerClosed` check

```go
// main.go lines 41-43
go func() {
    if err := server.ListenAndServe(); err != nil {
        slog.Error("failed to start server", "error", err.Error())
    }
}()
```

When you call `server.Shutdown()`, `ListenAndServe` returns `http.ErrServerClosed`. That's not an error — it's the expected signal that the server shut down cleanly. But your code logs it as an error.

### Fix

```go
go func() {
    if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
        slog.Error("failed to start server", "error", err.Error())
        os.Exit(1)  // actually exit — if the server can't start, don't just log and continue
    }
}()
```

---

## 🟢 Improvement #2: Route should be `/healthz` not `/health`

```go
r.Get("/health", ...)  // yours
r.Get("/healthz", ...) // convention
```

Small thing. The convention across the industry (Kubernetes, Google, every major platform) is `/healthz`. The `z` comes from Google's internal convention (they also have `/readyz`, `/livez`, `/statusz`). Using `/healthz` signals to other devs "I know the convention." And if you ever deploy to Kubernetes, its health check probes default to looking for `/healthz`.

Also, the API spec we wrote says `/healthz`. Keep the contract and the code in sync.

---

## 🟢 Improvement #3: .gitignore is too minimal

Your `.gitignore` is just `.env`. Add the standard Go ignores:

```
# Environment
.env
.env.*

# Go binary output
*.exe
/ember

# IDE
.idea/
.vscode/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Test
coverage.out
```

---

## Summary

| # | Severity | File | Issue | Status |
|---|----------|------|-------|--------|
| 1 | 🔴 Bug | main.go:28 | Passing constructor instead of handler to chi | Fix required |
| 2 | 🔴 Bug | main.go:32-34 | Timeouts in nanoseconds not seconds | Fix required |
| 3 | 🔴 Bug | main.go:48 | Shutdown timeout in nanoseconds | Fix required |
| 4 | 🟡 Design | config.go | No fallback defaults, struct tags are decorative | Fix required |
| 5 | 🟡 Design | health.go:22-28 | Headers set after body written | Fix required |
| 6 | 🟢 Improve | main.go:41 | Missing `ErrServerClosed` check | Recommended |
| 7 | 🟢 Improve | main.go:28 | `/health` → `/healthz` | Recommended |

**3 bugs, 2 design fixes, 2 improvements.** Fix the reds and yellows, then ping me. The greens are recommended but won't block the merge.

---

## What you did well

Don't skip this part — knowing what you got right is as important as knowing what you got wrong:

1. **Project structure is correct.** `cmd/server/`, `internal/config/`, `internal/handler/` — exactly right.
2. **You used `slog` from the start.** Most beginners default to `fmt.Println`. You didn't.
3. **Constructor pattern for HealthHandler.** `NewHealthHandler()` returning a `*HealthHandler` — that's idiomatic Go. This is called the "constructor function" pattern and you'll use it for every struct.
4. **Graceful shutdown is there.** Signal channel, goroutine for ListenAndServe, Shutdown call — the structure is right. Just the Duration bug.
5. **Config is a separate package.** You didn't dump config reading into `main.go`. Good separation.
6. **You used `json.NewEncoder(w).Encode()`** instead of `json.Marshal()` + `w.Write()`. The encoder is slightly better because it streams directly to the writer without allocating an intermediate `[]byte`. (Though for a 100-byte health response, the difference is zero.)

---

## About the 1-hour timing

> it took 1 hour man

Here's the dirty secret: that first hour included:
- Reading and understanding 4 new concepts
- Figuring out Go module system
- Setting up project structure
- Writing code
- Debugging

Task 2 will be the same concepts (handler, config, slog) + one new thing (database). It'll take 45 minutes. Task 3 will take 30. By task 5 you'll be writing handlers in 10 minutes without thinking.

This is called **unconscious competence** — the stage where the pattern is so drilled that your fingers type it before your brain thinks about it. You're currently at **conscious incompetence** (you know what you don't know). That's the hardest stage but also where learning is fastest.

Fix the issues, ping me, and we merge.
