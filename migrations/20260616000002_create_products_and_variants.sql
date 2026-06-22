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
    roast_level TEXT NOT NULL DEFAULT 'medium' CHECK (roast_level IN ('light', 'medium', 'medium-dark', 'dark')),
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
