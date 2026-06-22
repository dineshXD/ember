package service

import (
	"context"
	"fmt"

	"github.com/dineshxd/ember/internal/model"
	"github.com/dineshxd/ember/internal/repository"
)

type CartService struct {
	cartRepo repository.CartRepository
}

func NewCartService(cartRepo repository.CartRepository) *CartService {
	return &CartService{cartRepo: cartRepo}
}

// GetCart loads the full cart grouped by shop with shipping calculated.
func (s *CartService) GetCart(ctx context.Context, sessionToken string) (*model.Cart, error) {
	cartID, err := s.cartRepo.GetOrCreateBySession(ctx, sessionToken)
	if err != nil {
		return nil, err
	}

	return s.assembleCart(ctx, cartID)
}

// AddItem adds a variant to the cart (or increments quantity if already present).
// Returns the full updated cart.
func (s *CartService) AddItem(ctx context.Context, sessionToken string, variantID string, quantity int) (*model.Cart, error) {
	cartID, err := s.cartRepo.GetOrCreateBySession(ctx, sessionToken)
	if err != nil {
		return nil, err
	}

	_, err = s.cartRepo.AddItem(ctx, cartID, variantID, quantity)
	if err != nil {
		return nil, fmt.Errorf("add item: %w", err)
	}

	return s.assembleCart(ctx, cartID)
}

// UpdateItem changes the quantity of a cart item. Returns the full updated cart.
func (s *CartService) UpdateItem(ctx context.Context, sessionToken string, itemID string, quantity int) (*model.Cart, error) {
	cartID, err := s.cartRepo.GetOrCreateBySession(ctx, sessionToken)
	if err != nil {
		return nil, err
	}

	if err := s.cartRepo.UpdateItemQuantity(ctx, itemID, quantity); err != nil {
		return nil, fmt.Errorf("update item: %w", err)
	}

	return s.assembleCart(ctx, cartID)
}

// RemoveItem deletes a cart item. Returns the full updated cart.
func (s *CartService) RemoveItem(ctx context.Context, sessionToken string, itemID string) (*model.Cart, error) {
	cartID, err := s.cartRepo.GetOrCreateBySession(ctx, sessionToken)
	if err != nil {
		return nil, err
	}

	if err := s.cartRepo.RemoveItem(ctx, itemID); err != nil {
		return nil, fmt.Errorf("remove item: %w", err)
	}

	return s.assembleCart(ctx, cartID)
}

// assembleCart is the shared logic — loads flat rows, groups by shop, calculates shipping.
func (s *CartService) assembleCart(ctx context.Context, cartID string) (*model.Cart, error) {
	rows, err := s.cartRepo.GetCartItems(ctx, cartID)
	if err != nil {
		return nil, err
	}

	// Group by shop using a map + order slice (maps are unordered in Go)
	shopGroupMap := make(map[string]*model.ShopGroup)
	shopOrder := []string{}

	for _, row := range rows {
		group, exists := shopGroupMap[row.ShopSlug]
		if !exists {
			group = &model.ShopGroup{
				Shop: model.ShopSummary{
					Slug:        row.ShopSlug,
					Name:        row.ShopName,
					AccentColor: row.AccentColor,
				},
			}
			shopGroupMap[row.ShopSlug] = group
			shopOrder = append(shopOrder, row.ShopSlug)
		}

		lineTotal := row.Price * row.Quantity
		group.Items = append(group.Items, model.CartItem{
			ID:          row.ItemID,
			ProductName: row.ProductName,
			ProductSlug: row.ProductSlug,
			Variant: model.Variant{
				ID:    row.VariantID,
				Size:  row.Size,
				Grind: row.Grind,
				Price: row.Price,
			},
			Quantity:  row.Quantity,
			LineTotal: lineTotal,
		})
		group.Subtotal += lineTotal
	}

	// Calculate shipping per shop and build final slice
	var shopGroups []model.ShopGroup
	var totalSubtotal, totalShipping int

	for _, slug := range shopOrder {
		group := shopGroupMap[slug]

		// Find shipping info for this shop from any row belonging to it
		for _, row := range rows {
			if row.ShopSlug == slug {
				if row.FreeShippingThreshold > 0 && group.Subtotal >= row.FreeShippingThreshold {
					group.Shipping = 0
				} else {
					group.Shipping = row.FlatShippingRate
				}
				break
			}
		}

		totalSubtotal += group.Subtotal
		totalShipping += group.Shipping
		shopGroups = append(shopGroups, *group)
	}

	// Handle empty cart — return empty slice not nil
	if shopGroups == nil {
		shopGroups = []model.ShopGroup{}
	}

	return &model.Cart{
		ID:         cartID,
		ShopGroups: shopGroups,
		Totals: model.CartTotals{
			Subtotal:  totalSubtotal,
			Shipping:  totalShipping,
			Total:     totalSubtotal + totalShipping,
			ShopCount: len(shopGroups),
		},
	}, nil
}
