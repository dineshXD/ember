/**
 * Mock catalog — stands in for the Go API until it's live, now matching the
 * updated schema (categories, roastLevel lowercase, variants with stock /
 * weightGrams / compareAtPrice, shops with flatShippingRate).
 *
 * When the API arrives: delete this file, replace the selectors with fetch()
 * calls returning the same types. Components won't change.
 *
 * (lowestPrice / roastLabel are display helpers; they'll move to a lib/catalog
 * module when the API lands. Kept here for now to limit churn.)
 */
import type {
  Shop,
  Product,
  Variant,
  Category,
  RoastLevel,
  Paise,
} from "./types";

export const CATEGORIES: Category[] = [
  { id: "cat-so", slug: "single-origin", name: "Single Origin", sortOrder: 1 },
  { id: "cat-blend", slug: "blends", name: "Blends", sortOrder: 2 },
  { id: "cat-decaf", slug: "decaf", name: "Decaf", sortOrder: 3 },
];

export const SHOPS: Shop[] = [
  {
    id: "kettle",
    slug: "kettle",
    name: "Kettle & Stone",
    city: "Bengaluru",
    description: "Clean, washed single origins built for the pour-over crowd.",
    accentColor: "#3f6f5f",
    freeShippingThreshold: 79900,
    flatShippingRate: 6000,
    estimatedDeliveryDays: 4,
    active: true,
  },
  {
    id: "slowpour",
    slug: "slowpour",
    name: "Slowpour",
    city: "Mumbai",
    description: "Loud, fruit-forward naturals. Coffee that tastes like jam.",
    accentColor: "#a8443c",
    freeShippingThreshold: 99900,
    flatShippingRate: 6000,
    estimatedDeliveryDays: 5,
    active: true,
  },
  {
    id: "drift",
    slug: "drift",
    name: "Drift Roasters",
    city: "Goa",
    description: "Easygoing coastal blends, made for milk and slow mornings.",
    accentColor: "#9a6b2f",
    freeShippingThreshold: 89900,
    flatShippingRate: 5000,
    estimatedDeliveryDays: 6,
    active: true,
  },
  {
    id: "highland",
    slug: "highland",
    name: "Highland Estate",
    city: "Chikmagalur",
    description: "Estate-direct Indian coffee, grown where it all began.",
    accentColor: "#6a5a8a",
    freeShippingThreshold: 69900,
    flatShippingRate: 5000,
    estimatedDeliveryDays: 5,
    active: true,
  },
];

type RawProduct = Omit<Product, "variants" | "images" | "shop" | "category"> & {
  base: Paise;
};

const RAW: RawProduct[] = [
  {
    id: "yirg",
    shopId: "kettle",
    categoryId: "cat-so",
    name: "Yirgacheffe",
    slug: "yirgacheffe",
    shortDescription: "Bright, floral, tea-like.",
    description:
      "Bright and floral with a tea-like body — like a spring morning in a cup.",
    origin: "Ethiopia",
    roastLevel: "light",
    process: "Washed",
    altitude: "1,900–2,200m",
    tastingNotes: ["Jasmine", "Bergamot", "Peach"],
    featured: true,
    active: true,
    base: 65000,
  },
  {
    id: "geisha",
    shopId: "kettle",
    categoryId: "cat-so",
    name: "Panama Geisha",
    slug: "panama-geisha",
    shortDescription: "Lychee and honey, wildly aromatic.",
    description:
      "The one we wait all year for. Wildly aromatic and tea-like, lychee and honey.",
    origin: "Panama",
    roastLevel: "light",
    process: "Washed",
    altitude: "1,700–1,900m",
    tastingNotes: ["Jasmine", "Lychee", "Honey"],
    featured: true,
    active: true,
    base: 120000,
  },
  {
    id: "guat",
    shopId: "kettle",
    categoryId: "cat-so",
    name: "Antigua",
    slug: "antigua",
    shortDescription: "Chocolate, citrus, nutty.",
    description:
      "A classic, comforting cup. Chocolate sweetness, gentle citrus, a nutty finish.",
    origin: "Guatemala",
    roastLevel: "medium",
    process: "Washed",
    altitude: "1,500–1,700m",
    tastingNotes: ["Cocoa", "Orange", "Almond"],
    featured: false,
    active: true,
    base: 62000,
  },
  {
    id: "sidamo",
    shopId: "slowpour",
    categoryId: "cat-so",
    name: "Sidamo Natural",
    slug: "sidamo-natural",
    shortDescription: "Jammy, berry-forward natural.",
    description:
      "Dried whole with the fruit on, so it drinks like a glass of berries.",
    origin: "Ethiopia",
    roastLevel: "light",
    process: "Natural",
    altitude: "1,800–2,000m",
    tastingNotes: ["Blueberry", "Cocoa", "Wine"],
    featured: true,
    active: true,
    base: 68000,
  },
  {
    id: "brazil",
    shopId: "slowpour",
    categoryId: "cat-so",
    name: "Fazenda Natural",
    slug: "fazenda-natural",
    shortDescription: "Nutty, sweet, easygoing.",
    description:
      "Nutty, sweet and easygoing, with a soft cherry edge over a peanut base.",
    origin: "Brazil",
    roastLevel: "medium",
    process: "Natural",
    altitude: "1,100–1,300m",
    tastingNotes: ["Peanut", "Caramel", "Cherry"],
    featured: false,
    active: true,
    base: 54000,
  },
  {
    id: "drift",
    shopId: "drift",
    categoryId: "cat-blend",
    name: "The Drift Blend",
    slug: "the-drift-blend",
    shortDescription: "Sweet, full-bodied everyday blend.",
    description:
      "Our everyday signature — sweet as espresso, smooth through a filter.",
    origin: "House Blend",
    roastLevel: "medium-dark",
    process: "Blend",
    altitude: "Mixed",
    tastingNotes: ["Toffee", "Cherry", "Cedar"],
    featured: true,
    active: true,
    base: 52000,
  },
  {
    id: "night",
    shopId: "drift",
    categoryId: "cat-decaf",
    name: "Nightcap Decaf",
    slug: "nightcap-decaf",
    shortDescription: "All the ritual, none of the buzz.",
    description:
      "Naturally decaffeinated with sugarcane so the sweetness stays put.",
    origin: "Colombia",
    roastLevel: "medium",
    process: "Sugarcane EA",
    altitude: "1,600m",
    tastingNotes: ["Cocoa nib", "Plum", "Brown sugar"],
    featured: false,
    active: true,
    base: 60000,
  },
  {
    id: "chik",
    shopId: "highland",
    categoryId: "cat-so",
    name: "Chikmagalur Estate",
    slug: "chikmagalur-estate",
    shortDescription: "Caramel, fig, a warm spiced tail.",
    description:
      "Grown where Indian coffee began. Caramel sweetness, a warm spiced tail.",
    origin: "India",
    roastLevel: "medium",
    process: "Natural",
    altitude: "1,100–1,400m",
    tastingNotes: ["Caramel", "Fig", "Spice"],
    featured: true,
    active: true,
    base: 48000,
  },
  {
    id: "monsoon",
    shopId: "highland",
    categoryId: "cat-so",
    name: "Monsoon Malabar",
    slug: "monsoon-malabar",
    shortDescription: "Bold, low-acid, built for milk.",
    description:
      "Aged in the Malabar monsoon winds. Bold, low-acid, syrupy — built for milk.",
    origin: "India",
    roastLevel: "dark",
    process: "Monsooned",
    altitude: "1,000–1,200m",
    tastingNotes: ["Dark chocolate", "Pepper", "Oak"],
    featured: true,
    active: true,
    base: 46000,
  },
  {
    id: "baba",
    shopId: "highland",
    categoryId: "cat-so",
    name: "Baba Budangiri",
    slug: "baba-budangiri",
    shortDescription: "Bright, honeyed, tea-like.",
    description:
      "From the hills where coffee first entered India. Bright, honeyed, tea-like.",
    origin: "India",
    roastLevel: "light",
    process: "Washed",
    altitude: "1,400–1,600m",
    tastingNotes: ["Citrus", "Honey", "Black tea"],
    featured: false,
    active: true,
    base: 52000,
  },
];

const SIZES: { size: string; mult: number; grams: number }[] = [
  { size: "250g", mult: 1, grams: 250 },
  { size: "500g", mult: 1.9, grams: 500 },
  { size: "1kg", mult: 3.4, grams: 1000 },
];
const GRINDS = ["Whole bean", "Filter", "Espresso", "Moka pot"];
const roundToRupee = (paise: number) => Math.round(paise / 100) * 100;

function makeVariants(productId: string, base: Paise): Variant[] {
  const variants: Variant[] = [];
  for (const { size, mult, grams } of SIZES) {
    for (const grind of GRINDS) {
      variants.push({
        id: `${productId}-${size}-${grind}`.replace(/\s+/g, "-").toLowerCase(),
        productId,
        size,
        grind,
        price: roundToRupee(base * mult),
        compareAtPrice: null,
        stock: 50,
        weightGrams: grams,
        sku: `${productId}-${size}-${grind.replace(/\s+/g, "")}`.toUpperCase(),
        active: true,
      });
    }
  }
  return variants;
}

export const PRODUCTS: Product[] = RAW.map(({ base, ...rest }) => ({
  ...rest,
  images: [], // no real photos yet; UI falls back to a placeholder
  variants: makeVariants(rest.id, base),
}));

/* ---- selectors / helpers ---- */
const shopById = (id: string) => SHOPS.find((s) => s.id === id);
const categoryById = (id: string) => CATEGORIES.find((c) => c.id === id);

export function withShop(p: Product): Product {
  return {
    ...p,
    shop: shopById(p.shopId),
    category: categoryById(p.categoryId),
  };
}
export function lowestPrice(p: Product): Paise {
  return Math.min(...p.variants.map((v) => v.price));
}
export function featuredProducts(): Product[] {
  return PRODUCTS.filter((p) => p.featured).map(withShop);
}
export function getProduct(id: string): Product | undefined {
  const p = PRODUCTS.find((x) => x.id === id);
  return p ? withShop(p) : undefined;
}
export function productsByShop(slug: string): Product[] {
  const shop = SHOPS.find((s) => s.slug === slug);
  if (!shop) return [];
  return PRODUCTS.filter((p) => p.shopId === shop.id).map(withShop);
}

const ROAST_LABELS: Record<RoastLevel, string> = {
  light: "Light",
  medium: "Medium",
  "medium-dark": "Medium-Dark",
  dark: "Dark",
};
export function roastLabel(level: RoastLevel): string {
  return ROAST_LABELS[level];
}
