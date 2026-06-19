package repository

import (
	"context"
)

type CartRepository interface {
	// GetOrCreateBySession finds or creates a cart for a session token
	GetOrCreateBySession(ctx context.Context, sessionToken string) (cartID string, err error)
	// AddItem inserts a cart item or increments quantity if the variant already exists
	// Returns the cart item ID
	AddItem(ctx context.Context, cartID string, variantID string, quantity int) (string, error)
	// UpdateItemQuantity updates the quantity of a specific cart item
	UpdateItemQuantity(ctx context.Context, itemID string, quantity int) error
	// RemoveItem removes an item from the cart
	RemoveItem(ctx context.Context, itemID string) error
	// GetCartItems returns all items in a cart with product and shop info (for assembly)
	GetCartItems(ctx context.Context, cartID string) ([]CartItemRow, error)
}
type CartItemRow struct {
	ItemID                string
	VariantID             string
	Size                  string
	Grind                 string
	Price                 int
	Quantity              int
	ProductName           string
	ProductSlug           string
	ShopSlug              string
	ShopName              string
	AccentColor           string
	FreeShippingThreshold int
	FlatShippingRate      int
}
