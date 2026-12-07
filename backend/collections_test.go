package backend

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestCollectionsPersistence(t *testing.T) {
	path := filepath.Join(t.TempDir(), "store.json")
	var mux *http.ServeMux
	reopen := func() {
		api, err := New(path)
		if err != nil {
			t.Fatal(err)
		}
		mux = http.NewServeMux()
		api.Register(mux)
	}
	var guest *http.Cookie
	request := func(body string, want int) collectionsView {
		t.Helper()
		method := http.MethodGet
		if body != "" {
			method = http.MethodPost
		}
		req := httptest.NewRequest(method, "/api/collections", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		if guest != nil {
			req.AddCookie(guest)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("got %d, want %d: %s", rec.Code, want, rec.Body)
		}
		if guest == nil {
			guest = rec.Result().Cookies()[0]
		}
		var view collectionsView
		if want == 200 {
			if err := json.Unmarshal(rec.Body.Bytes(), &view); err != nil {
				t.Fatal(err)
			}
		}
		return view
	}
	reopen()
	request("", 200)
	request(`{"list":"favorites","action":"import","ids":["yamaha-reface-cs","unknown","yamaha-reface-cs"]}`, 200)
	request(`{"list":"comparison","action":"add","id":"yamaha-reface-cs"}`, 200)
	request(`{"list":"comparison","action":"add","id":"korg-minilogue-xd"}`, 200)
	request(`{"list":"comparison","action":"add","id":"arturia-minifreak"}`, 200)
	request(`{"list":"comparison","action":"add","id":"novation-bass-station-ii"}`, 409)
	request(`{"list":"comparison","action":"add","id":"unknown"}`, 400)
	reopen()
	view := request("", 200)
	if len(view.Favorites) != 1 || len(view.Comparison) != 3 || len(view.Products) != 3 {
		t.Fatalf("lists were not restored: %+v", view)
	}
	hasKeyboard := false
	for _, row := range view.Rows {
		if row.Label == "Клавиатура" {
			hasKeyboard = row.Different && row.Values[0] == row.Values[1] && row.Values[2] != row.Values[0]
		}
	}
	if !hasKeyboard {
		t.Fatal("missing or incorrect keyboard differences")
	}
	view = request(`{"list":"comparison","action":"clear"}`, 200)
	if len(view.Comparison) != 0 || len(view.Favorites) != 1 {
		t.Fatal("clear must affect only comparison")
	}
}
