package repository

import (
	"context"

	"github.com/dineshxd/ember/internal/model"
)

type ShopRepository interface {
	List(ctx context.Context) ([]model.Shop, error)
	GetBySlug(ctx context.Context, slug string) (*model.Shop, error)
}
