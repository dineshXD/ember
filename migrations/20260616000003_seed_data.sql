-- +goose Up

-- Categories
INSERT INTO categories (slug, name, sort_order) VALUES
    ('single-origin', 'Single Origin', 1),
    ('blends', 'Blends', 2),
    ('decaf', 'Decaf', 3);

-- Shops (the 4 roasters from the prototype)
-- Shops (the 4 roasters from the prototype)
INSERT INTO shops (
    slug,
    name,
    city,
    description,
    accent_color,
    logo_url,
    banner_url,
    contact_email,
    free_shipping_threshold,
    flat_shipping_rate,
    estimated_delivery_days
)
VALUES
    (
        'kettle',
        'Kettle & Stone',
        'Bengaluru',
        'Clean, washed single origins built for the pour-over crowd.',
        '#3f6f5f',
        '',
        '',
        'hello@kettlestone.in',
        79900,
        6000,
        4
    ),
    (
        'slowpour',
        'Slowpour',
        'Mumbai',
        'Loud, fruit-forward naturals. Coffee that tastes like jam.',
        '#a8443c',
        '',
        '',
        'hello@slowpour.in',
        99900,
        6000,
        5
    ),
    (
        'drift',
        'Drift Roasters',
        'Goa',
        'Easygoing coastal blends, made for milk and slow mornings.',
        '#9a6b2f',
        '',
        '',
        'hello@driftroasters.in',
        89900,
        6000,
        5
    ),
    (
        'highland',
        'Highland Estate',
        'Chikmagalur',
        'Estate-direct Indian coffee, grown where it all began.',
        '#6a5a8a',
        '',
        '',
        'hello@highlandestate.in',
        69900,
        6000,
        4
    );

-- Products
-- Note: we need the shop_id and category_id from the rows we just inserted.
-- We use subqueries to reference them by slug (stable) instead of UUID (random).

INSERT INTO products (shop_id, category_id, name, slug, description, origin, roast_level, process, altitude, tasting_notes, featured) VALUES
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Yirgacheffe', 'yirgacheffe', 'Bright and floral with a tea-like body. Tastes like a spring morning — delicate, perfumed, clean on the finish.', 'Ethiopia', 'light', 'Washed', '1,900–2,200m', ARRAY['Jasmine','Bergamot','Peach'], true),
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Antigua', 'antigua', 'A classic, comforting cup. Rounded chocolate sweetness, gentle citrus lift, a nutty lingering finish.', 'Guatemala', 'medium', 'Washed', '1,500–1,700m', ARRAY['Cocoa','Orange','Almond'], false),
    ((SELECT id FROM shops WHERE slug='kettle'), (SELECT id FROM categories WHERE slug='single-origin'), 'Panama Geisha', 'panama-geisha', 'The one we wait all year for. Wildly aromatic and tea-like, with lychee and honey notes that evolve as it cools.', 'Panama', 'light', 'Washed', '1,700–1,900m', ARRAY['Jasmine','Lychee','Honey'], true),
    ((SELECT id FROM shops WHERE slug='slowpour'), (SELECT id FROM categories WHERE slug='single-origin'), 'Sidamo Natural', 'sidamo-natural', 'Dried whole with the fruit on, so it drinks like a glass of berries. Big, jammy, and unapologetically loud.', 'Ethiopia', 'light', 'Natural', '1,800–2,000m', ARRAY['Blueberry','Cocoa','Wine'], true),
    ((SELECT id FROM shops WHERE slug='slowpour'), (SELECT id FROM categories WHERE slug='single-origin'), 'Fazenda Natural', 'fazenda-natural', 'Nutty, sweet and easygoing. The natural process gives it a soft cherry edge over a peanut-brittle base.', 'Brazil', 'medium', 'Natural', '1,100–1,300m', ARRAY['Peanut','Caramel','Cherry'], false),
    ((SELECT id FROM shops WHERE slug='drift'), (SELECT id FROM categories WHERE slug='blends'), 'The Drift Blend', 'drift-blend', 'Our everyday signature — forgiving and full-bodied. Sweet as espresso, smooth through a filter.', 'House Blend', 'medium-dark', 'Blend', 'Mixed', ARRAY['Toffee','Cherry','Cedar'], true),
    ((SELECT id FROM shops WHERE slug='drift'), (SELECT id FROM categories WHERE slug='decaf'), 'Nightcap Decaf', 'nightcap-decaf', 'All of the ritual, none of the buzz. Naturally decaffeinated with sugarcane so the sweetness stays put.', 'Colombia', 'medium', 'Sugarcane EA', '1,600m', ARRAY['Cocoa nib','Plum','Brown sugar'], false),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Chikmagalur Estate', 'chikmagalur-estate', 'Grown where Indian coffee began. Soft caramel sweetness, dried-fruit depth, a warm spiced tail.', 'India', 'medium', 'Natural', '1,100–1,400m', ARRAY['Caramel','Fig','Spice'], true),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Monsoon Malabar', 'monsoon-malabar', 'Aged in the Malabar coast monsoon winds. Bold, low-acid, syrupy — built for milk and big mugs.', 'India', 'dark', 'Monsooned', '1,000–1,200m', ARRAY['Dark chocolate','Pepper','Oak'], false),
    ((SELECT id FROM shops WHERE slug='highland'), (SELECT id FROM categories WHERE slug='single-origin'), 'Baba Budangiri', 'baba-budangiri', 'From the hills where the first beans were smuggled into India. Bright, honeyed, and surprisingly tea-like.', 'India', 'light', 'Washed', '1,400–1,600m', ARRAY['Citrus','Honey','Black tea'], false);

-- Variants (each product gets 3 sizes × 1 default grind = 3 variants to start)
-- We'll use a naming convention for SKUs: SHOP-PRODUCT-SIZE-GRIND
-- Pricing: 250g = base price, 500g = base × 1.9, 1kg = base × 3.4

-- Helper: we generate variants for each product with a cross join pattern
-- For now, let's do it explicitly to keep it clear

-- Yirgacheffe (base ₹650 = 65000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '250g', 'Whole bean', 65000, 50, 'KS-YIRG-250-WB'),
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '500g', 'Whole bean', 123500, 30, 'KS-YIRG-500-WB'),
    ((SELECT id FROM products WHERE slug='yirgacheffe'), '1kg', 'Whole bean', 221000, 15, 'KS-YIRG-1KG-WB');

-- Antigua (base ₹620 = 62000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='antigua'), '250g', 'Whole bean', 62000, 40, 'KS-ANTI-250-WB'),
    ((SELECT id FROM products WHERE slug='antigua'), '500g', 'Whole bean', 117800, 25, 'KS-ANTI-500-WB'),
    ((SELECT id FROM products WHERE slug='antigua'), '1kg', 'Whole bean', 210800, 10, 'KS-ANTI-1KG-WB');

-- Panama Geisha (base ₹1200 = 120000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='panama-geisha'), '250g', 'Whole bean', 120000, 20, 'KS-GEIS-250-WB'),
    ((SELECT id FROM products WHERE slug='panama-geisha'), '500g', 'Whole bean', 228000, 10, 'KS-GEIS-500-WB'),
    ((SELECT id FROM products WHERE slug='panama-geisha'), '1kg', 'Whole bean', 408000, 5, 'KS-GEIS-1KG-WB');

-- Sidamo Natural (base ₹680 = 68000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '250g', 'Whole bean', 68000, 45, 'SP-SIDA-250-WB'),
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '500g', 'Whole bean', 129200, 20, 'SP-SIDA-500-WB'),
    ((SELECT id FROM products WHERE slug='sidamo-natural'), '1kg', 'Whole bean', 231200, 10, 'SP-SIDA-1KG-WB');

-- Fazenda Natural (base ₹540 = 54000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '250g', 'Whole bean', 54000, 60, 'SP-FAZE-250-WB'),
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '500g', 'Whole bean', 102600, 30, 'SP-FAZE-500-WB'),
    ((SELECT id FROM products WHERE slug='fazenda-natural'), '1kg', 'Whole bean', 183600, 15, 'SP-FAZE-1KG-WB');

-- The Drift Blend (base ₹520 = 52000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='drift-blend'), '250g', 'Whole bean', 52000, 80, 'DR-DRFT-250-WB'),
    ((SELECT id FROM products WHERE slug='drift-blend'), '500g', 'Whole bean', 98800, 40, 'DR-DRFT-500-WB'),
    ((SELECT id FROM products WHERE slug='drift-blend'), '1kg', 'Whole bean', 176800, 20, 'DR-DRFT-1KG-WB');

-- Nightcap Decaf (base ₹600 = 60000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '250g', 'Whole bean', 60000, 35, 'DR-NIGH-250-WB'),
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '500g', 'Whole bean', 114000, 20, 'DR-NIGH-500-WB'),
    ((SELECT id FROM products WHERE slug='nightcap-decaf'), '1kg', 'Whole bean', 204000, 10, 'DR-NIGH-1KG-WB');

-- Chikmagalur Estate (base ₹480 = 48000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '250g', 'Whole bean', 48000, 70, 'HL-CHIK-250-WB'),
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '500g', 'Whole bean', 91200, 35, 'HL-CHIK-500-WB'),
    ((SELECT id FROM products WHERE slug='chikmagalur-estate'), '1kg', 'Whole bean', 163200, 20, 'HL-CHIK-1KG-WB');

-- Monsoon Malabar (base ₹460 = 46000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '250g', 'Whole bean', 46000, 55, 'HL-MONS-250-WB'),
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '500g', 'Whole bean', 87400, 30, 'HL-MONS-500-WB'),
    ((SELECT id FROM products WHERE slug='monsoon-malabar'), '1kg', 'Whole bean', 156400, 15, 'HL-MONS-1KG-WB');

-- Baba Budangiri (base ₹520 = 52000 paise)
INSERT INTO variants (product_id, size, grind, price, stock, sku) VALUES
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '250g', 'Whole bean', 52000, 40, 'HL-BABA-250-WB'),
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '500g', 'Whole bean', 98800, 20, 'HL-BABA-500-WB'),
    ((SELECT id FROM products WHERE slug='baba-budangiri'), '1kg', 'Whole bean', 176800, 10, 'HL-BABA-1KG-WB');

-- +goose Down
DELETE FROM variants;
DELETE FROM products;
DELETE FROM categories;
DELETE FROM shops;
