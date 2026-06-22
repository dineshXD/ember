package model

import "time"

/*
 * omitempty means: if this field is the zero value (empty string for string, 0 for int, nil for pointer),
 *  don't include it in the JSON output at all. Without it, empty strings appear as "website_url": "" — ugly and wasteful.
 */

type Shop struct {
	ID                    string    `json:"id"`
	Slug                  string    `json:"slug"`
	Name                  string    `json:"name"`
	City                  string    `json:"city"`
	Description           string    `json:"description"`
	AccentColor           string    `json:"accent_color"`
	LogoURL               string    `json:"logo_url"`
	BannerURL             string    `json:"banner_url"`
	WebsiteURL            string    `json:"website_url,omitempty"`
	InstagramHandle       string    `json:"instagram_handle,omitempty"`
	FreeShippingThreshold int       `json:"free_shipping_threshold"`
	FlatShippingRate      int       `json:"flat_shipping_rate"`
	EstimatedDeliveryDays int       `json:"estimated_delivery_days"`
	CreatedAt             time.Time `json:"created_at"`
}
