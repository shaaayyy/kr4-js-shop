package backend

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"mime"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"
)

//go:embed catalog.json
var catalogJSON []byte

type product struct {
	ID          string      `json:"id"`
	Description string      `json:"description"`
	Brand       string      `json:"brand"`
	Title       string      `json:"title"`
	Category    string      `json:"category"`
	Price       int         `json:"price"`
	Image       string      `json:"image"`
	Alt         string      `json:"alt"`
	Type        string      `json:"type"`
	Prototype   string      `json:"prototype,omitempty"`
	Specs       [][2]string `json:"specs,omitempty"`
	Items       []string    `json:"items,omitempty"`
}

type API struct {
	store    *store
	products map[string]product
}

type Options struct {
	// SecureCookies is required when the public HTTPS connection terminates at a reverse proxy.
	SecureCookies bool
}

func New(databasePath string) (*API, error) {
	return NewWithOptions(databasePath, Options{})
}

func NewWithOptions(databasePath string, options Options) (*API, error) {
	store, err := openStore(databasePath)
	if err != nil {
		return nil, err
	}
	store.secureCookies = options.SecureCookies
	var catalog []product
	if err := json.Unmarshal(catalogJSON, &catalog); err != nil {
		return nil, err
	}
	products := make(map[string]product, len(catalog))
	for _, item := range catalog {
		products[item.ID] = item
	}
	api := &API{store: store, products: products}
	if err := api.updatePriceHistory(); err != nil {
		return nil, err
	}
	return api, nil
}

func (a *API) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/products", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write(catalogJSON)
	})
	mux.HandleFunc("GET /api/collections", a.getCollections)
	mux.HandleFunc("POST /api/collections", a.updateCollections)
	mux.HandleFunc("GET /api/session", a.getSession)
	mux.HandleFunc("GET /api/support/chat", a.getSupportChat)
	mux.HandleFunc("POST /api/support/chat", a.sendSupportMessage)
	mux.HandleFunc("POST /api/register", a.register)
	mux.HandleFunc("POST /api/login", a.login)
	mux.HandleFunc("POST /api/logout", a.logout)
	mux.HandleFunc("POST /api/orders/quote", a.quoteOrder)
	mux.HandleFunc("POST /api/orders", a.createOrder)
	mux.HandleFunc("GET /api/account", a.getAccount)
	mux.HandleFunc("POST /api/account/notifications/read", a.readNotifications)
	mux.HandleFunc("POST /api/account/preferences", a.savePreferences)
}

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func reject(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}

func readJSON(w http.ResponseWriter, r *http.Request, value any) bool {
	contentType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if contentType != "application/json" {
		reject(w, http.StatusUnsupportedMediaType, "Ожидается запрос в формате JSON.")
		return false
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil || decoder.Decode(new(any)) != io.EOF {
		reject(w, http.StatusBadRequest, "Некорректные данные запроса.")
		return false
	}
	return true
}

func storageError(w http.ResponseWriter, err error) {
	log.Printf("store: %v", err)
	reject(w, http.StatusInternalServerError, "Не удалось сохранить данные. Попробуйте ещё раз.")
}

func validEmail(value string) bool {
	address, err := mail.ParseAddress(value)
	return err == nil && address.Address == value && len(value) <= 254
}

func validLength(value string, min, max int) bool {
	count := utf8.RuneCountInString(value)
	return count >= min && count <= max
}

const sessionCookie = "freq_session"
const sessionLifetime = 7 * 24 * time.Hour

type credentials struct {
	Login    string `json:"login"`
	Email    string `json:"email,omitempty"`
	Password string `json:"password"`
}

func passwordHash(password string, salt []byte) []byte {
	// Salt and key length are fixed by the server.
	hash, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	if err != nil {
		panic(err)
	}
	return hash
}

func startSession(w http.ResponseWriter, r *http.Request, s *store, login string) {
	token := hex.EncodeToString(randomBytes(32))
	now := time.Now()
	for key, session := range s.sessions {
		if !session.Expires.After(now) {
			delete(s.sessions, key)
		}
	}
	if old, err := r.Cookie(sessionCookie); err == nil {
		delete(s.sessions, old.Value)
	}
	s.sessions[token] = session{Login: login, Expires: now.Add(sessionLifetime)}
	s.setSessionCookie(w, r, token, int(sessionLifetime.Seconds()))
}

func randomBytes(size int) []byte {
	bytes := make([]byte, size)
	_, _ = rand.Read(bytes)
	return bytes
}

func validHexToken(value string) bool {
	if len(value) != 32 {
		return false
	}
	_, err := hex.DecodeString(value)
	return err == nil
}

// visitorKey requires the store lock.
func (s *store) visitorKey(w http.ResponseWriter, r *http.Request, name, path string) string {
	if login := s.currentLogin(r); login != "" {
		return "account:" + login
	}
	if cookie, err := r.Cookie(name); err == nil && validHexToken(cookie.Value) {
		return "guest:" + cookie.Value
	}
	token := hex.EncodeToString(randomBytes(16))
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: token, Path: path, HttpOnly: true,
		SameSite: http.SameSiteStrictMode, Secure: s.secureCookies || r.TLS != nil,
		MaxAge: int((30 * 24 * time.Hour).Seconds()),
	})
	return "guest:" + token
}

func (s *store) setSessionCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookie, Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: s.secureCookies || r.TLS != nil,
	})
}

// currentLogin requires the caller to hold the store lock.
func (s *store) currentLogin(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return ""
	}
	session, exists := s.sessions[cookie.Value]
	if !exists {
		return ""
	}
	if !session.Expires.After(time.Now()) {
		delete(s.sessions, cookie.Value)
		return ""
	}
	return session.Login
}

func (a *API) getSession(w http.ResponseWriter, r *http.Request) {
	s := a.store
	s.mu.Lock()
	user, ok := s.db.Accounts[s.currentLogin(r)]
	s.mu.Unlock()
	if !ok {
		respond(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	respond(w, http.StatusOK, map[string]profile{"profile": user.Profile})
}

func (a *API) register(w http.ResponseWriter, r *http.Request) {
	var input credentials
	if !readJSON(w, r, &input) {
		return
	}
	input.Login = strings.TrimSpace(input.Login)
	input.Email = strings.TrimSpace(input.Email)
	if !validLength(input.Login, 1, 60) || !validEmail(input.Email) || !validLength(input.Password, 8, 128) {
		reject(w, http.StatusBadRequest, "Введите логин, корректную почту и пароль длиной от 8 до 128 символов.")
		return
	}
	login := strings.ToLower(input.Login)
	salt := randomBytes(16)
	user := account{Profile: profile{Login: input.Login, Email: input.Email}, Salt: salt, Hash: passwordHash(input.Password, salt)}

	s := a.store
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.db.Accounts[login]; exists {
		reject(w, http.StatusConflict, "Этот логин уже зарегистрирован. Выберите «Войти».")
		return
	}
	s.db.Accounts[login] = user
	if err := s.save(); err != nil {
		delete(s.db.Accounts, login)
		storageError(w, err)
		return
	}
	startSession(w, r, s, login)
	respond(w, http.StatusCreated, map[string]profile{"profile": user.Profile})
}

func (a *API) login(w http.ResponseWriter, r *http.Request) {
	var input credentials
	if !readJSON(w, r, &input) {
		return
	}
	login := strings.ToLower(strings.TrimSpace(input.Login))
	s := a.store
	s.mu.Lock()
	user, exists := s.db.Accounts[login]
	s.mu.Unlock()
	if !exists || !validLength(input.Password, 8, 128) ||
		subtle.ConstantTimeCompare(user.Hash, passwordHash(input.Password, user.Salt)) != 1 {
		reject(w, http.StatusUnauthorized, "Проверьте логин и пароль.")
		return
	}
	s.mu.Lock()
	startSession(w, r, s, login)
	s.mu.Unlock()
	respond(w, http.StatusOK, map[string]profile{"profile": user.Profile})
}

func (a *API) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookie); err == nil {
		a.store.mu.Lock()
		delete(a.store.sessions, cookie.Value)
		a.store.mu.Unlock()
	}
	a.store.setSessionCookie(w, r, "", -1)
	respond(w, http.StatusOK, map[string]any{"profile": nil})
}
