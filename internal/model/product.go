package model

import "time"

// ProductSummary — compact version for list/grid views
type ProductSummary struct {
	ID           string      `json:"id"`
	Name         string      `json:"name"`
	Slug         string      `json:"slug"`
	ShortDesc    string      `json:"short_description,omitempty"`
	Origin       string      `json:"origin"`
	RoastLevel   string      `json:"roast_level"`
	Category     string      `json:"category"`
	BasePrice    int         `json:"base_price"`
	TastingNotes []string    `json:"tasting_notes"`
	Featured     bool        `json:"featured"`
	Shop         ShopSummary `json:"shop"`
	CreatedAt    time.Time   `json:"created_at"`
}

// ShopSummary — minimal shop info nested in product responses
type ShopSummary struct {
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	AccentColor string `json:"accent_color"`
}

// ProductDetail — full version for PDP
type ProductDetail struct {
	ProductSummary           // embed the summary fields
	Description    string    `json:"description"`
	Process        string    `json:"process"`
	Altitude       string    `json:"altitude"`
	Variants       []Variant `json:"variants"`
	Shop           Shop      `json:"shop"` // full shop on PDP, not summary
}

// Variant — a specific size/grind/price combination
type Variant struct {
	ID             string `json:"id"`
	Size           string `json:"size"`
	Grind          string `json:"grind"`
	Price          int    `json:"price"`
	CompareAtPrice *int   `json:"compare_at_price,omitempty"` // pointer — null in JSON when nil
	Stock          int    `json:"stock"`
	SKU            string `json:"sku"`
}

// pagination - cursor based pagination
type Pagination struct {
	NextCursor *string `json:"next_cursor"`
	HasMore    bool    `json:"has_more"`
}
