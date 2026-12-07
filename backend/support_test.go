package backend

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSupportChat(t *testing.T) {
	path := filepath.Join(t.TempDir(), "store.json")
	makeServer := func() (*API, *http.ServeMux) {
		t.Helper()
		api, err := New(path)
		if err != nil {
			t.Fatal(err)
		}
		mux := http.NewServeMux()
		api.Register(mux)
		return api, mux
	}
	api, mux := makeServer()
	chat := func(question, id string, cookie *http.Cookie, want int) (supportView, *http.Cookie) {
		t.Helper()
		method := "GET"
		var body []byte
		if id != "" {
			method = "POST"
			body, _ = json.Marshal(map[string]string{"question": question, "id": id})
		}
		req := httptest.NewRequest(method, "/api/support/chat", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s: got %d, want %d: %s", method, rec.Code, want, rec.Body)
		}
		var view supportView
		if rec.Code < 300 {
			if err := json.Unmarshal(rec.Body.Bytes(), &view); err != nil {
				t.Fatal(err)
			}
		}
		cookies := rec.Result().Cookies()
		if len(cookies) > 0 {
			return view, cookies[0]
		}
		return view, nil
	}

	view, guest := chat("", "", nil, 200)
	if guest == nil || !guest.HttpOnly || guest.Name != supportCookie || view.Greeting == "" || len(view.Exchanges) != 0 {
		t.Fatalf("invalid guest chat: %+v, %v", view, guest)
	}
	id := strings.Repeat("1", 32)
	question := "Какой синтезатор выбрать до 60 тысяч рублей?"
	view, _ = chat(question, id, guest, 201)
	if len(view.Exchanges) != 1 || len(view.Exchanges[0].Reply.Links) != 1 || view.Exchanges[0].Reply.Links[0].URL != "product.html?id=yamaha-reface-cs" {
		t.Fatalf("unexpected budget recommendation: %+v", view.Exchanges)
	}
	view, _ = chat(question, id, guest, 200)
	if len(view.Exchanges) != 1 {
		t.Fatal("retry created a duplicate")
	}
	chat("другой вопрос", id, guest, 409)
	chat(strings.Repeat("я", 501), strings.Repeat("2", 32), guest, 400)
	view, _ = chat("", "", nil, 200)
	if len(view.Exchanges) != 0 {
		t.Fatal("another browser received private history")
	}

	accountCookie := &http.Cookie{Name: sessionCookie, Value: "test-session"}
	api.store.sessions[accountCookie.Value] = session{Login: "alice", Expires: time.Now().Add(time.Hour)}
	view, _ = chat("Какие есть скидки?", id, accountCookie, 201)
	if len(view.Exchanges) != 1 || len(view.Exchanges[0].Reply.Links) == 0 || !strings.Contains(view.Exchanges[0].Reply.Links[0].Label, "экономия") {
		t.Fatalf("no savings shown: %+v", view.Exchanges)
	}
	api, mux = makeServer()
	view, _ = chat("", "", guest, 200)
	if len(view.Exchanges) != 1 || view.Exchanges[0].Question != question {
		t.Fatal("guest history was not restored independently from account history")
	}
	api.store.sessions["next-session"] = session{Login: "alice", Expires: time.Now().Add(time.Hour)}
	view, _ = chat("", "", &http.Cookie{Name: sessionCookie, Value: "next-session"}, 200)
	if len(view.Exchanges) != 1 || view.Exchanges[0].Question != "Какие есть скидки?" {
		t.Fatal("account history was not restored after sign-in")
	}
}
