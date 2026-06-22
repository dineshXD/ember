package handler

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/dineshxd/ember/internal/repository"
)

type ProductHandler struct {
	repo repository.ProductRepository
}

func NewProductHandler(repo repository.ProductRepository) *ProductHandler {
	return &ProductHandler{repo: repo}
}

func (h *ProductHandler) List(w http.ResponseWriter, r *http.Request) {
	filter := repository.ProductFilter{
		Category: r.URL.Query().Get("category"),
		Roast:    r.URL.Query().Get("roast"),
		ShopSlug: r.URL.Query().Get("shop"), // API spec says ?shop=kettle, not ?shopSlug=
		Cursor:   r.URL.Query().Get("cursor"),
	}

	// parse limit with default value and clamp to 1-50
	limit := 20
	if l := r.URL.Query().Get("limit"); l != "" {
		parsed, err := strconv.Atoi(l)
		if err == nil && parsed > 0 && parsed <= 50 {
			limit = parsed
		}
	}
	filter.Limit = limit

	products, pagination, err := h.repo.List(r.Context(), filter)
	if err != nil {
		slog.Error("failed to list products", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data":       products,
		"pagination": pagination,
	})
}

func (h *ProductHandler) ListByShop(w http.ResponseWriter, r *http.Request) {
	shopSlug := chi.URLParam(r, "slug")

	// ListByShop reuses the same filters (category, cursor, limit)
	filter := repository.ProductFilter{
		Category: r.URL.Query().Get("category"),
		Roast:    r.URL.Query().Get("roast"),
		Cursor:   r.URL.Query().Get("cursor"),
	}

	limit := 20
	if l := r.URL.Query().Get("limit"); l != "" {
		parsed, err := strconv.Atoi(l)
		if err == nil && parsed > 0 && parsed <= 50 {
			limit = parsed
		}
	}
	filter.Limit = limit

	products, pagination, err := h.repo.ListByShop(r.Context(), shopSlug, filter)
	if err != nil {
		slog.Error("failed to list products by shop", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data":       products,
		"pagination": pagination,
	})
}

func (h *ProductHandler) GetBySlug(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	product, err := h.repo.GetBySlug(r.Context(), slug)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "not_found", "product not found")
			return
		}
		slog.Error("failed to get product", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": product,
	})
}
