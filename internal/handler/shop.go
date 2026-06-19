package handler

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/dineshxd/ember/internal/repository"
)

type ShopHandler struct {
	repo repository.ShopRepository
}

func NewShopHandler(repo repository.ShopRepository) *ShopHandler {
	return &ShopHandler{repo: repo}
}

func (h *ShopHandler) List(w http.ResponseWriter, r *http.Request) {
	shops, err := h.repo.List(r.Context())
	if err != nil {
		slog.Error("failed to list shops", "error", err.Error())                                       // log internally
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong") // generic to client
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data":  shops,
		"count": len(shops),
	})

}
func (h *ShopHandler) GetBySlug(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug") // extract slug from URL param
	shop, err := h.repo.GetBySlug(r.Context(), slug)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "not_found", "shop not found")
			return
		}
		slog.Error("failed to get shop by slug", "error", err.Error())                                       // log internally
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong") // generic to client
		return
	}
	// writeJSON(w, http.StatusOK, shop)
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": shop,
	})

}
