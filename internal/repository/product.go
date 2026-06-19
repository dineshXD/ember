package repository

import (
	"context"

	"github.com/dineshxd/ember/internal/model"
)

// ProductFilter holds the optional query parameters
type ProductFilter struct {
	Category string
	Roast    string
	ShopSlug string // used in cross-shop browse not in ListByShop
	Cursor   string
	Limit    int
}

type ProductRepository interface {
	List(ctx context.Context, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error)
	GetBySlug(ctx context.Context, slug string) (*model.ProductDetail, error)
	ListByShop(ctx context.Context, shopSlug string, filter ProductFilter) ([]model.ProductSummary, model.Pagination, error)
}
