# Task 4 — Code Review + Fix + Logic Explained

> **Date**: 18 June 2026  
> **Context**: Dinesh attempted Task 4, got stuck on the repository logic, wants every decision explained

---

## Question 1: Why is `NextCursor` a `*string` (pointer) not `string`?

```go
type Pagination struct {
    NextCursor *string `json:"next_cursor"`   // pointer
    HasMore    bool    `json:"has_more"`
}
```

Here's the difference in JSON output:

```go
// With *string (pointer):
// When there IS a next page:
cursor := "QmFiYS1CdWRhbmdpcmk="
p := Pagination{NextCursor: &cursor, HasMore: true}
// JSON: {"next_cursor": "QmFiYS1CdWRhbmdpcmk=", "has_more": true}

// When there is NO next page:
p := Pagination{NextCursor: nil, HasMore: false}
// JSON: {"next_cursor": null, "has_more": false}
```

```go
// With string (value):
// When there is NO next page:
p := Pagination{NextCursor: "", HasMore: false}
// JSON: {"next_cursor": "", "has_more": false}
```

See the difference? With a plain `string`, you can't represent "absent." An empty string `""` is a **value** — it means "the cursor is an empty string." But what we want is "there is no cursor" — which is `null` in JSON.

The frontend code looks like this:

```javascript
// With *string → null:
if (response.pagination.next_cursor !== null) {
    fetchNextPage(response.pagination.next_cursor);  // clean
}

// With string → "":
if (response.pagination.next_cursor !== "") {
    fetchNextPage(response.pagination.next_cursor);  // works but "" is ambiguous
}
```

**Rule**: Use a pointer when the absence of a value is meaningful. For `NextCursor`, the absence means "you're on the last page." For `HasMore`, there's no ambiguity — `false` clearly means no more pages. So `bool` is fine.

---

## Question 2: `c.slug AS category_slug` but no categories model?

You're right — there's no `Category` model because we don't need one. A category is just a slug string (`"single-origin"`, `"blends"`, `"decaf"`). In the `ProductSummary` model:

```go
Category string `json:"category"`  // just a string, not a struct
```

When you scan:

```go
var categorySlug string
rows.Scan(/* ... */, &categorySlug)
p.Category = categorySlug
```

We don't create a `Category` struct because:
- Categories have no meaningful fields beyond `slug` and `name`
- The API only returns the slug (for filtering)
- If we ever need the full name, we'd either include it in the query or create a model then

Don't create models for data you're not using. A `string` is enough.

---

## Now — the bugs in your code and the complete fix

I found **9 issues** across the 4 files. Let me go through each, then give you the corrected code with every line explained.

### Issue 1: `List()` — The query is broken (SQL isn't constructed properly)

```go
// Line 46-60: You have TWO WHERE clauses
query := fmt.Sprintf(`
    SELECT ...
    FROM products p
    JOIN shops s ON s.id = p.shop_id
    JOIN categories c ON c.id = p.category_id
    WHERE p.active = true          ← HARDCODED WHERE (this should not be here)
      -- dynamic filters here
    ORDER BY p.name ASC
    LIMIT $N                       ← literal "$N" string, not a real parameter
`, whereClause)                    ← whereClause goes WHERE? Into the format string? There's no %s!
```

The `fmt.Sprintf` has no `%s` placeholder, so `whereClause` is silently ignored. And the query has a hardcoded `WHERE p.active = true` AND a `LIMIT $N` which is a literal string, not a parameter.

### Issue 2: `List()` — Category scanned as struct field, not string

```go
// Line 72: You wrote
&p.Category.Slug
// But Category is a string, not a struct. It should be:
&p.Category
```

### Issue 3: `List()` — No pagination logic at all

You return `model.Pagination{}` always. No `LIMIT+1` trick, no cursor encoding/decoding, no `HasMore` check.

### Issue 4: `List()` — Cursor not decoded from base64

The client sends a base64-encoded cursor. You need to decode it before using in SQL.

### Issue 5: `GetBySlug()` — Error from Query 1 not checked before Query 2

```go
// Lines 82-104: Query 1
err := r.pool.QueryRow(ctx, ...).Scan(...)
// Line 107: Query 2 starts immediately — but what if Query 1 failed?
rows, err := r.pool.Query(ctx, ...)  // err is reassigned, Query 1 error is lost!
```

If Query 1 returns `pgx.ErrNoRows` (product not found), you skip the error and run Query 2 with an empty `p.ID`, which returns no variants. Then you return an empty product. The 404 is lost.

### Issue 6: `ListByShop()` — Missing columns, no JOINs, wrong return type

```go
// Line 131-136: Only selects 6 columns
SELECT id, name, slug, short_description, featured, created_at
```

But `ProductSummary` has 12 fields (origin, roast_level, tasting_notes, base_price, shop, category). The scan will fail because column count doesn't match scan targets.

Also, `ListByShop` returns `([]model.ProductSummary, error)` on lines 138 and 144 — but the interface expects `([]model.ProductSummary, model.Pagination, error)`.

### Issue 7: `ListByShop()` — Should reuse `List()` with filter

`ListByShop` should call `List()` with `filter.ShopSlug` set, not duplicate the query. DRY.

### Issue 8: `main.go` — Duplicate route group

```go
// Lines 46-49: Route group 1
r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", shopHandler.List)
    r.Get("/shops/{slug}", shopHandler.GetBySlug)
})

// Lines 54-61: Route group 2 — registers same routes AGAIN
r.Route("/api/v1", func(r chi.Router) {
    r.Get("/shops", shopHandler.List)          // duplicate!
    r.Get("/shops/{slug}", shopHandler.GetBySlug)  // duplicate!
    r.Get("/shops/{slug}/products", productHandler.ListByShop)
    r.Get("/products", productHandler.List)
    r.Get("/products/{slug}", productHandler.GetBySlug)
})
```

You have two `/api/v1` route groups. The second one re-registers `/shops` and `/shops/{slug}`. With chi, the second group's routes may shadow the first. Merge them into one group.

### Issue 9: `handler/product.go` — ShopSlug query param name mismatch

```go
// Line 24
ShopSlug: r.URL.Query().Get("shopSlug"),  // camelCase
```

The API spec says `?shop=kettle`, not `?shopSlug=kettle`. Query params are lowercase/kebab-case, not camelCase.

---

Now let me fix everything.
