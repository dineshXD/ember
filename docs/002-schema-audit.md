# Schema Audit — "What's actually missing?"

> **Date**: 16 June 2026  
> **Triggered by**: Dinesh asking "what if a shop owner wants to add pics?"  
> **Goal**: Get the schema right BEFORE running migrations, so we don't ALTER TABLE every week

---

## The thinking process

Hey Dinesh, you're absolutely right to stop and question this. I was designing from the prototype — 10 hardcoded coffees, no images, no real merchant experience. The prototype is a customer's view. But the schema needs to serve **three audiences**:

1. **The customer** browsing and buying coffee
2. **The roaster** managing their shop, products, and orders
3. **The platform** (us) tracking everything across shops

Let me walk through each table and think about what's actually missing. I'm going to debate each field — is it needed for v1, or is it "nice to have that we'll never build"?

---

## Table: `shops` — What a real roaster profile needs

Your current schema:

```sql
id, slug, name, city, description, accent_color, free_shipping_threshold, active, created_at, updated_at
```

What's missing? Let me think about what a roaster like Blue Tokai or Subko would need:

### Images — the big one you caught

A shop needs at minimum:
- **Logo** — small square image, shown on product cards and the cart grouping
- **Banner** — wide image for the storefront header (the hero area in the prototype)

```
Brain A: "Should we make a generic images table that both shops and 
         products reference?"

Brain B: "A shop always has EXACTLY one logo and EXACTLY one banner. 
         That's not a one-to-many relationship — it's one-to-one. 
         Putting them in a separate table means a JOIN for every 
         shop query. Just use columns."

Brain A: "But what if they want multiple banners? A carousel?"

Brain B: "They don't. Go look at any marketplace — Etsy seller 
         pages, Amazon storefronts, even Shopify stores. One logo, 
         one banner. If we ever need a carousel (we won't), we can 
         add a shop_banners table later. Don't build for hypotheticals."
```

**Decision: Two URL columns on shops.** `logo_url` and `banner_url`. Simple, one-to-one, no JOIN.

But wait — where do the actual images live? Not in Postgres (never store binary files in a database). The URLs point to a storage service. For v1:
- Local development: files on disk served by Go (`/uploads/shops/kettle/logo.webp`)
- Production: Cloudflare R2 or AWS S3 (`https://cdn.ember.dinesh.engineer/shops/kettle/logo.webp`)

We don't need to build the upload system yet. The columns just store URLs. The upload endpoint comes later.

### Contact & identity

A roaster needs to be contactable (by us, the platform, for operational stuff), and they need a web presence:

```
Brain A: "Do we need email and phone on the shops table?"

Brain B: "Not for the customer-facing side — customers don't contact 
         roasters directly (we're the platform). But the ADMIN side 
         needs it. The question is: does this go on shops or on a 
         separate shop_owners/users table?
         
         For v1 with 4 roasters: put contact_email on shops. 
         When we add multi-user teams for a shop, we'll add a 
         shop_members table. Don't over-normalize for 4 rows."
```

What about their website/Instagram? Real roasters flex their social presence. And from the prototype, the storefront shows `kettle.ember.coffee` — that's a vanity subdomain. The `slug` already powers this.

### Shipping details

The prototype has `free_shipping_threshold` but nothing about:
- Where do they ship FROM? (City is there but not full address)
- What's their flat shipping rate? (The prototype uses ₹60 flat — is that per shop?)
- Estimated delivery days?

```
Brain A: "Should we add a full shipping_address, shipping_rate, 
         and estimated_delivery_days?"

Brain B: "For v1 with 4 roasters who all ship pan-India: 
         flat_shipping_rate (in paise) and estimated_delivery_days 
         are enough. We don't need a full address model for the 
         roaster's warehouse — that's an operations detail that 
         belongs in the admin panel, not the public schema.
         
         When we add zone-based shipping (₹60 to Bengaluru, ₹120 
         to Delhi), we'll create a shipping_zones table. For now, 
         one rate per shop."
```

### Updated shops table

```sql
CREATE TABLE shops (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                    TEXT NOT NULL UNIQUE,
    name                    TEXT NOT NULL,
    city                    TEXT NOT NULL,
    description             TEXT NOT NULL DEFAULT '',
    accent_color            TEXT NOT NULL DEFAULT '#000000',
    
    -- Images (URLs to CDN/storage)
    logo_url                TEXT NOT NULL DEFAULT '',
    banner_url              TEXT NOT NULL DEFAULT '',
    
    -- Contact (platform-internal, not shown to customers in v1)
    contact_email           TEXT NOT NULL DEFAULT '',
    
    -- Social / web presence
    website_url             TEXT NOT NULL DEFAULT '',
    instagram_handle        TEXT NOT NULL DEFAULT '',
    
    -- Shipping
    free_shipping_threshold INT  NOT NULL DEFAULT 0,      -- in paise (0 = always free)
    flat_shipping_rate      INT  NOT NULL DEFAULT 6000,   -- in paise (₹60 default)
    estimated_delivery_days INT  NOT NULL DEFAULT 5,
    
    -- State
    active                  BOOLEAN NOT NULL DEFAULT true,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## Table: `products` — What's missing from the catalog

Your current schema:

```sql
id, shop_id, category_id, name, slug, description, origin, roast_level, process, altitude, 
tasting_notes, featured, active, created_at, updated_at
```

### Images — products NEED multiple images

This is where it gets interesting. A shop has exactly 1 logo and 1 banner. But a product can have:
- A primary image (shown on cards/grid)
- 2-5 gallery images (shown on the PDP)
- Maybe an image per variant? (usually not for coffee — same bag, different size)

This IS a one-to-many relationship. We need a separate table.

```
Brain A: "Just put image_urls TEXT[] on products — array of URLs."

Brain B: "Arrays work for tasting_notes because those are just strings 
         you display. But images need ordering (which one is primary?), 
         alt text (accessibility), and maybe a type (hero, lifestyle, 
         detail). An array of URLs can't carry that metadata.
         
         Also, if you ever want to query 'show me all images across 
         products for a shop' (admin dashboard, CDN cleanup), an 
         array column is impossible to index."

Brain A: "What about JSONB? [{url, alt, sort_order, is_primary}]"

Brain B: "JSONB is tempting. It's flexible and avoids a JOIN. But:
         1. No foreign key integrity (can't enforce product_id exists)
         2. No unique constraint (can't prevent duplicate URLs)
         3. Updating one image means rewriting the entire JSONB column
         4. Hard to query across products
         
         For tasting notes (small, rarely queried independently): 
         array is fine. For images (need ordering, metadata, queried 
         independently): use a table."
```

**Decision: `product_images` table.**

```sql
CREATE TABLE product_images (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    url         TEXT NOT NULL,
    alt_text    TEXT NOT NULL DEFAULT '',
    sort_order  INT NOT NULL DEFAULT 0,    -- 0 = primary/hero image
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_images_product ON product_images(product_id, sort_order);
```

**The convention:** `sort_order = 0` is the primary image. The API can grab it with `WHERE sort_order = 0` or just `ORDER BY sort_order LIMIT 1`. No need for a separate `is_primary` boolean.

### Short description vs long description

The prototype has both — a tagline on the card ("Jasmine · Bergamot · Peach") and a longer description on the PDP. But those taglines are the tasting notes, not a separate field.

What real coffee sites have:
- **Short description**: 1-2 sentences shown on the card/listing (Blue Tokai does this)
- **Full description**: The longer story, shown on PDP

```
Brain A: "Is this over-engineering? We can just truncate the 
         description for cards."

Brain B: "Truncation looks bad. '...delicate, perfumed, cl...' 
         The roaster should write a specific short version. 
         Every e-commerce platform (Shopify, WooCommerce) has 
         both. It's one column. Just add it."
```

**Decision: Add `short_description TEXT`.**

### What about weight? (for shipping)

```
Brain A: "We need weight per product for shipping calculations."

Brain B: "Weight goes on the VARIANT, not the product. A 250g bag 
         weighs ~280g with packaging. A 1kg bag weighs ~1050g. 
         The product itself doesn't have a weight — the variant does.
         
         Also, for v1 we're doing flat-rate shipping per shop, 
         not weight-based. So weight is nice-to-have metadata, 
         not critical. But adding it to variants now is cheap and 
         prevents an ALTER TABLE later."
```

**Decision: Add `weight_grams INT` to variants.**

### Roast date / freshness

This is coffee-specific. Specialty coffee drinkers care about when beans were roasted. Some roasters print the roast date on the bag and only sell within 30 days of roasting.

```
Brain A: "Add roast_date to products? Or variants?"

Brain B: "Neither. Roast date changes with every batch — the same 
         Yirgacheffe product gets roasted weekly. This is operational 
         data (closer to inventory), not catalog data. 
         
         For v1: skip it. If roasters want to display freshness, 
         they can mention it in the description. A proper roast-date 
         system needs a batch/lot model, which is a v2 feature."
```

**Decision: Skip for v1. Too close to inventory management.**

### Compare-at price (for sales)

```
Brain A: "What if a roaster wants to run a 10% off sale?"

Brain B: "The standard e-commerce pattern is compare_at_price on 
         the variant. The card shows '₹585' crossed out and '₹520' 
         next to it. Shopify does this exact pattern.
         
         It's one nullable INT column on variants. Cheap to add, 
         painful to ALTER TABLE later."
```

**Decision: Add `compare_at_price INT` to variants (nullable — null means no sale).**

### Low stock threshold

When stock drops below a threshold, the roaster should get notified and the customer should see "Only 3 left!"

```
Brain A: "Add low_stock_threshold to variants?"

Brain B: "Add it to SHOPS, not variants. Each roaster has their own 
         idea of 'low.' One roaster with small batches might set it 
         to 5. A larger one might set it to 20. One setting per shop 
         is cleaner than configuring it per variant.
         
         Actually, do we even need this on the table? It's a 
         notification preference, not schema data. We can hardcode 
         threshold = 10 in the Go code for v1 and make it 
         configurable later."
```

**Decision: Skip the column. Hardcode threshold in Go for v1.**

### Meta / SEO fields

```
Brain A: "Products need meta_title and meta_description for SEO."

Brain B: "Eventually, yes. But for v1 we generate SEO from the 
         product name + shop name + tasting notes. Auto-generated 
         meta tags are fine until you have enough traffic to care 
         about SEO optimization.
         
         Adding these now adds two columns that will be empty for 
         months. Skip."
```

**Decision: Skip for v1. Auto-generate from existing fields.**

---

## Table: `variants` — Updated

Current:
```sql
id, product_id, size, grind, price, stock, sku, active, created_at
```

Updated:
```sql
CREATE TABLE variants (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id       UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size             TEXT NOT NULL,
    grind            TEXT NOT NULL,
    price            INT  NOT NULL,            -- in paise
    compare_at_price INT,                      -- in paise, NULL = no sale
    stock            INT  NOT NULL DEFAULT 0,
    weight_grams     INT  NOT NULL DEFAULT 0,  -- for future shipping calc
    sku              TEXT NOT NULL UNIQUE,
    active           BOOLEAN NOT NULL DEFAULT true,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (product_id, size, grind)
);
```

Two new columns: `compare_at_price` and `weight_grams`. Both cheap, both prevent future ALTER TABLE.

---

## Tables we're NOT adding yet (and why)

| Table | Why not yet |
|---|---|
| `users` / `customers` | Task 15 (auth). We need cart first, and carts work with session tokens before auth. |
| `carts` / `cart_items` | Task 6. Schema is straightforward, no ambiguity. |
| `checkouts` / `orders` / `order_items` | Task 8. The hard one. We'll design it carefully when we get there. |
| `reviews` | Post-MVP. Needs users + orders first. No point designing it now. |
| `shipping_zones` | Only if we need zone-based pricing. Flat rate per shop is fine for v1. |
| `discount_codes` / `promotions` | Post-MVP. compare_at_price handles manual sales. |
| `shop_members` / `roles` | When a roaster has a team. Overkill for 4 roasters. |

**Rule:** Don't create empty tables waiting for code that doesn't exist yet. Every table should have at least one endpoint that reads/writes it within the next 2 tasks. Otherwise it's speculative schema — and speculative schema always turns out wrong.

---

## The final migration files

Here's what your 3 migration files should contain. Replace your current ones before running `goose up`:

### Migration 1: shops

```sql
-- +goose Up
CREATE TABLE shops (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                    TEXT NOT NULL UNIQUE,
    name                    TEXT NOT NULL,
    city                    TEXT NOT NULL,
    description             TEXT NOT NULL DEFAULT '',
    accent_color            TEXT NOT NULL DEFAULT '#000000',
    logo_url                TEXT NOT NULL DEFAULT '',
    banner_url              TEXT NOT NULL DEFAULT '',
    contact_email           TEXT NOT NULL DEFAULT '',
    website_url             TEXT NOT NULL DEFAULT '',
    instagram_handle        TEXT NOT NULL DEFAULT '',
    free_shipping_threshold INT  NOT NULL DEFAULT 0,
    flat_shipping_rate      INT  NOT NULL DEFAULT 6000,
    estimated_delivery_days INT  NOT NULL DEFAULT 5,
    active                  BOOLEAN NOT NULL DEFAULT true,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_shops_slug ON shops(slug);

-- +goose Down
DROP TABLE IF EXISTS shops;
```

### Migration 2: products, product_images, variants

```sql
-- +goose Up
CREATE TABLE categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    sort_order  INT  NOT NULL DEFAULT 0
);

CREATE TABLE products (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id           UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    category_id       UUID NOT NULL REFERENCES categories(id),
    name              TEXT NOT NULL,
    slug              TEXT NOT NULL,
    short_description TEXT NOT NULL DEFAULT '',
    description       TEXT NOT NULL DEFAULT '',
    origin            TEXT NOT NULL DEFAULT '',
    roast_level       TEXT NOT NULL DEFAULT 'medium',
    process           TEXT NOT NULL DEFAULT '',
    altitude          TEXT NOT NULL DEFAULT '',
    tasting_notes     TEXT[] NOT NULL DEFAULT '{}',
    featured          BOOLEAN NOT NULL DEFAULT false,
    active            BOOLEAN NOT NULL DEFAULT true,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (shop_id, slug)
);

CREATE INDEX idx_products_active ON products(active, created_at DESC);
CREATE INDEX idx_products_shop ON products(shop_id, active);

CREATE TABLE product_images (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    url         TEXT NOT NULL,
    alt_text    TEXT NOT NULL DEFAULT '',
    sort_order  INT  NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_images_product ON product_images(product_id, sort_order);

CREATE TABLE variants (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id       UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size             TEXT NOT NULL,
    grind            TEXT NOT NULL,
    price            INT  NOT NULL,
    compare_at_price INT,
    stock            INT  NOT NULL DEFAULT 0,
    weight_grams     INT  NOT NULL DEFAULT 0,
    sku              TEXT NOT NULL UNIQUE,
    active           BOOLEAN NOT NULL DEFAULT true,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (product_id, size, grind)
);

-- +goose Down
DROP TABLE IF EXISTS variants;
DROP TABLE IF EXISTS product_images;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
```

---

## Hey Dinesh — before you update the migrations

One thing I want you to think about:

**Should `roast_level` be a TEXT column or an ENUM?**

```sql
-- Option A: TEXT (what we have now)
roast_level TEXT NOT NULL DEFAULT 'medium'
-- Anyone can insert 'super-duper-dark' and it'll work. No validation at DB level.

-- Option B: Postgres ENUM
CREATE TYPE roast_level AS ENUM ('light', 'medium', 'medium-dark', 'dark');
-- DB-level constraint. INSERT with 'super-duper-dark' fails.

-- Option C: TEXT with CHECK constraint  
roast_level TEXT NOT NULL DEFAULT 'medium' CHECK (roast_level IN ('light', 'medium', 'medium-dark', 'dark'))
-- DB-level constraint, but easier to modify than ENUM (ENUMs are painful to ALTER in Postgres).
```

I lean toward **Option C** (TEXT + CHECK). Here's why:
- Postgres ENUMs are famously annoying to modify — you can ADD values but can't easily REMOVE or RENAME them without recreating the type.
- CHECK constraints can be dropped and recreated in a migration.
- TEXT keeps the column simple for Go (just a string, no custom type needed).

But this is a real design decision. What do you think? Pick one and tell me why when you submit your updated migrations. This is the kind of thinking that separates "I followed a tutorial" from "I made a deliberate choice."

Same question applies to: `process` (Washed, Natural, Honey, etc.) and `category.slug` — should those be constrained at the DB level?

Update your migration files with the new schema, run `goose up`, verify the tables, then ping me. I'll review the Task 2 Go code at the same time.
