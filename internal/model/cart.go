package model

// Cart is the assembled API response — NOT a database table.
// We query cart_items, JOIN with variants/products/shops,
// then group and calculate in Go code.
type Cart struct {
	ID         string      `json:"id"`
	ShopGroups []ShopGroup `json:"shop_groups"`
	Totals     CartTotals  `json:"totals"`
}

type ShopGroup struct {
	Shop     ShopSummary `json:"shop"`
	Items    []CartItem  `json:"items"`
	Subtotal int         `json:"subtotal"` // sum of line totals
	Shipping int         `json:"shipping"` // 0 if over free threshold
}

type CartItem struct {
	ID          string  `json:"id"`
	ProductName string  `json:"product_name"`
	ProductSlug string  `json:"product_slug"`
	Variant     Variant `json:"variant"`
	Quantity    int     `json:"quantity"`
	LineTotal   int     `json:"line_total"` // variant.price * quantity
}

type CartTotals struct {
	Subtotal  int `json:"subtotal"`
	Shipping  int `json:"shipping"`
	Total     int `json:"total"`
	ShopCount int `json:"shop_count"`
}
