-- +goose Up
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


-- Slug lookups will be frequent (every storefront page load)
CREATE UNIQUE INDEX idx_shops_slug ON shops(slug);

-- +goose Down
DROP TABLE IF EXISTS shops;
