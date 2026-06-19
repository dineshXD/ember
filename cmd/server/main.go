package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"time"

	"github.com/go-chi/cors"

	"github.com/dineshxd/ember/internal/config"
	"github.com/dineshxd/ember/internal/handler"
	"github.com/dineshxd/ember/internal/platform"
	"github.com/dineshxd/ember/internal/repository"
	"github.com/dineshxd/ember/internal/service"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	// load config
	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load config", "error", err.Error())
		os.Exit(1)
	}

	pool, err := platform.NewDatabasePool(context.Background(), cfg.DatabaseURL)
	if err != nil {
		slog.Error("failed to create database pool", "error", err.Error())
		os.Exit(1)
	}
	defer pool.Close()
	slog.Info("database pool created")

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	// CORS: credentials mode requires explicit origin, NOT wildcard "*"
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3000"},
		AllowedMethods:   []string{"GET", "POST", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type", "Authorization"},
		AllowCredentials: true,
	}))
	healthHandler := handler.NewHealthHandler(cfg.Version, pool)
	r.Get("/healthz", healthHandler.ServeHTTP)

	// Repositories
	shopRepo := repository.NewShopPostgresRepository(pool)
	productRepo := repository.NewPostgresProductRepository(pool)
	cartRepo := repository.NewPostgresCartRepository(pool)

	// Services
	cartService := service.NewCartService(cartRepo)

	// Handlers
	shopHandler := handler.NewShopHandler(shopRepo)
	productHandler := handler.NewProductHandler(productRepo)
	cartHandler := handler.NewCartHandler(cartService)

	r.Route("/api/v1", func(r chi.Router) {
		r.Use(handler.SessionMiddleware) // session cookie on all API routes

		// Shops
		r.Get("/shops", shopHandler.List)
		r.Get("/shops/{slug}", shopHandler.GetBySlug)
		r.Get("/shops/{slug}/products", productHandler.ListByShop)

		// Products
		r.Get("/products", productHandler.List)
		r.Get("/products/{slug}", productHandler.GetBySlug)

		// Cart
		r.Get("/cart", cartHandler.GetCart)
		r.Post("/cart/items", cartHandler.AddItem)
		r.Patch("/cart/items/{itemID}", cartHandler.UpdateItem)
		r.Delete("/cart/items/{itemID}", cartHandler.RemoveItem)
	})

	server := http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      r,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  120 * time.Second,
	}
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt)
	// start the server in a goroutine
	slog.Info("server starting", "port", server.Addr, "env", os.Getenv("ENV"))
	go func() {
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("failed to start server", "error", err.Error())
			os.Exit(1) // actually exit — if the server can't start, don't just log and continue
		}
	}()
	// block until the quit signal is received
	<-quit
	// giving 10 seconds to complete the in-flight requests
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		slog.Error("failed to shutdown server", "error", err.Error())
	}
}
