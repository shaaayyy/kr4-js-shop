package backend

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestStorefrontAPI(t *testing.T) {
	databasePath := filepath.Join(t.TempDir(), "state", "shop.json")
	api, err := New(databasePath)
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	api.Register(mux)
	request := func(method, route string, body any, cookie *http.Cookie, want int) *httptest.ResponseRecorder {
		t.Helper()
		var data []byte
		if body != nil {
			data, err = json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
		}
		req := httptest.NewRequest(method, route, bytes.NewReader(data))
		if body != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, route, rec.Code, want, rec.Body)
		}
		return rec
	}

	catalog := request("GET", "/api/products", nil, nil, 200)
	var products []product
	if err := json.Unmarshal(catalog.Body.Bytes(), &products); err != nil || len(products) != 19 {
		t.Fatalf("invalid catalog: %v, %d products", err, len(products))
	}

	input := credentials{Login: "Test User", Email: "test@example.test", Password: "sample-password"}
	registration := request("POST", "/api/register", input, nil, 201)
	cookie := registration.Result().Cookies()[0]
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteStrictMode {
		t.Fatal("session cookie is missing browser protections")
	}
	request("POST", "/api/register", input, nil, 409)
	session := request("GET", "/api/session", nil, cookie, 200)
	if !bytes.Contains(session.Body.Bytes(), []byte(input.Email)) {
		t.Fatal("signed-in profile is missing")
	}

	basket := orderInput{
		RequestID: "01234567-89ab-4cde-8123-456789abcdef",
		Name:      "Test User", Email: input.Email, Purpose: "Оформление заказа",
		Items: []cartItem{{ProductID: "korg-minilogue-xd", Quantity: 2}},
	}
	request("POST", "/api/orders", basket, cookie, 400)
	basket.City = "Москва"
	rec := request("POST", "/api/orders", basket, cookie, 201)
	var confirmation receipt
	if err := json.Unmarshal(rec.Body.Bytes(), &confirmation); err != nil {
		t.Fatal(err)
	}
	if confirmation.ID == "" || confirmation.Total != 173980 {
		t.Fatalf("invalid receipt: %+v", confirmation)
	}
	retry := request("POST", "/api/orders", basket, cookie, 200)
	if !bytes.Equal(rec.Body.Bytes(), retry.Body.Bytes()) {
		t.Fatal("retry returned a different receipt")
	}
	basket.Items[0].Quantity = 3
	request("POST", "/api/orders", basket, cookie, 409)

	request("POST", "/api/logout", map[string]string{}, cookie, 200)
	signedOut := request("GET", "/api/session", nil, cookie, 200)
	if signedOut.Body.String() != "{\"profile\":null}\n" {
		t.Fatal("logout did not revoke the session")
	}
	request("POST", "/api/login", credentials{Login: input.Login, Password: "wrong-password"}, nil, 401)

	reopened, err := New(databasePath)
	if err != nil {
		t.Fatal(err)
	}
	mux = http.NewServeMux()
	reopened.Register(mux)
	request("POST", "/api/login", input, nil, 200)
	if len(reopened.store.db.Orders) != 1 {
		t.Fatal("order was not persisted exactly once")
	}
	stored, err := os.ReadFile(databasePath)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(stored, []byte(input.Password)) {
		t.Fatal("database contains the original password")
	}
}
