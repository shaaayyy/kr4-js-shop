package backend

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestPromoCheckout(t *testing.T) {
	api, err := New(filepath.Join(t.TempDir(), "store.json"))
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	api.Register(mux)
	post := func(path string, body any, status int, result any) {
		t.Helper()
		value, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(value))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != status {
			t.Fatalf("%s: got %d, want %d: %s", path, rec.Code, status, rec.Body.String())
		}
		if result != nil {
			if err := json.Unmarshal(rec.Body.Bytes(), result); err != nil {
				t.Fatal(err)
			}
		}
	}

	digital := cartItem{ProductID: "cla-2a", Quantity: 1}
	hardware := cartItem{ProductID: "korg-minilogue-xd", Quantity: 1}
	mixed := []cartItem{digital, hardware}
	var quote orderPricing
	for _, test := range []struct {
		code     string
		discount int
	}{{"FREQ10", 9148}, {"PLUGIN15", 674}, {"GEAR5", 4350}} {
		post("/api/orders/quote", map[string]any{"items": mixed, "promoCode": test.code}, 200, &quote)
		if quote.Subtotal != 91480 || quote.Discount != test.discount || quote.Total != 91480-test.discount {
			t.Fatalf("%s: unexpected quote: %+v", test.code, quote)
		}
	}
	post("/api/orders/quote", map[string]any{"items": mixed, "promoCode": "INVALID"}, 400, nil)
	post("/api/orders/quote", map[string]any{"items": []cartItem{digital}, "promoCode": "GEAR5"}, 400, nil)

	input := orderInput{
		RequestID: "01234567-89ab-4cde-8123-456789abcdef",
		Name:      "Test User", Email: "test@example.test",
		Items: []cartItem{digital}, PromoCode: " plugin15 ",
	}
	var confirmation receipt
	post("/api/orders", input, 201, &confirmation)
	if confirmation.ID == "" || confirmation.PromoCode != "PLUGIN15" ||
		confirmation.Discount != 674 || confirmation.Total != 3816 {
		t.Fatalf("unexpected receipt: %+v", confirmation)
	}
	if saved := api.store.db.Orders[input.RequestID]; saved.Input.City != "" || saved.Input.Address != "" {
		t.Fatal("address must not be stored for digital orders")
	}
	post("/api/orders", input, 200, &confirmation)

	input.RequestID = "01234567-89ab-4cde-8123-456789ab0001"
	input.PromoCode = "INVALID"
	post("/api/orders", input, 400, nil)
	input.PromoCode = ""
	input.Items = nil
	post("/api/orders", input, 400, nil)
}
