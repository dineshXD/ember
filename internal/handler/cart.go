package handler

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/dineshxd/ember/internal/service"
)

type CartHandler struct {
	service *service.CartService
}

func NewCartHandler(svc *service.CartService) *CartHandler {
	return &CartHandler{service: svc}
}

// Request types
type addToCartRequest struct {
	VariantID string `json:"variant_id"`
	Quantity  int    `json:"quantity"`
}

type updateQuantityRequest struct {
	Quantity int `json:"quantity"`
}

// GetCart returns the full cart grouped by shop
func (h *CartHandler) GetCart(w http.ResponseWriter, r *http.Request) {
	token := GetSessionToken(r.Context())
	cart, err := h.service.GetCart(r.Context(), token)
	if err != nil {
		slog.Error("failed to get cart", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": cart,
	})
}

// AddItem adds a variant to the cart (POST /cart/items)
func (h *CartHandler) AddItem(w http.ResponseWriter, r *http.Request) {
	token := GetSessionToken(r.Context())

	var req addToCartRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_body", "invalid JSON")
		return
	}

	if req.VariantID == "" {
		writeError(w, http.StatusBadRequest, "validation_error", "variant_id is required")
		return
	}
	if req.Quantity <= 0 {
		writeError(w, http.StatusBadRequest, "validation_error", "quantity must be greater than 0")
		return
	}

	cart, err := h.service.AddItem(r.Context(), token, req.VariantID, req.Quantity)
	if err != nil {
		slog.Error("failed to add item to cart", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": cart,
	})
}

// UpdateItem changes the quantity of a cart item (PATCH /cart/items/{itemID})
func (h *CartHandler) UpdateItem(w http.ResponseWriter, r *http.Request) {
	token := GetSessionToken(r.Context())
	itemID := chi.URLParam(r, "itemID")

	var req updateQuantityRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_body", "invalid JSON")
		return
	}

	if req.Quantity <= 0 {
		writeError(w, http.StatusBadRequest, "validation_error", "quantity must be greater than 0")
		return
	}

	cart, err := h.service.UpdateItem(r.Context(), token, itemID, req.Quantity)
	if err != nil {
		slog.Error("failed to update cart item", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": cart,
	})
}

// RemoveItem deletes a cart item (DELETE /cart/items/{itemID})
func (h *CartHandler) RemoveItem(w http.ResponseWriter, r *http.Request) {
	token := GetSessionToken(r.Context())
	itemID := chi.URLParam(r, "itemID")

	cart, err := h.service.RemoveItem(r.Context(), token, itemID)
	if err != nil {
		slog.Error("failed to remove cart item", "error", err.Error())
		writeError(w, http.StatusInternalServerError, "internal_server_error", "something went wrong")
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"data": cart,
	})
}
