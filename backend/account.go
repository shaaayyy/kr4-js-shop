package backend

import (
	"encoding/hex"
	"maps"
	"net/http"
	"sort"
	"strconv"
	"time"
)

type priceDrop struct {
	ID       string    `json:"id"`
	OldPrice int       `json:"oldPrice"`
	Date     time.Time `json:"date"`
}

type notification struct {
	ID        string     `json:"id"`
	Kind      string     `json:"kind"`
	Title     string     `json:"title"`
	ProductID string     `json:"productId,omitempty"`
	OrderID   string     `json:"orderId,omitempty"`
	OldPrice  *int       `json:"oldPrice,omitempty"`
	Price     *int       `json:"price,omitempty"`
	Date      *time.Time `json:"date,omitempty"`
	Read      bool       `json:"read"`
}

type orderSummary struct {
	receipt
	Date  time.Time   `json:"date"`
	Lines []orderLine `json:"items"`
}

type accountView struct {
	Profile       profile        `json:"profile"`
	Orders        []orderSummary `json:"orders"`
	Notifications []notification `json:"notifications"`
	OffersEnabled bool           `json:"offersEnabled"`
}

func (a *API) updatePriceHistory() error {
	db := &a.store.db
	prices := make(map[string]int, len(a.products))
	drops := make(map[string]priceDrop)
	for id, item := range a.products {
		prices[id] = item.Price
		old, tracked := db.Prices[id]
		if tracked && item.Price < old {
			drops[id] = priceDrop{
				ID: "price:" + hex.EncodeToString(randomBytes(12)), OldPrice: old, Date: time.Now().UTC(),
			}
		} else if drop, active := db.PriceDrops[id]; active && old == item.Price {
			drops[id] = drop
		}
	}
	if maps.Equal(prices, db.Prices) && maps.Equal(drops, db.PriceDrops) {
		return nil
	}
	db.Prices, db.PriceDrops = prices, drops
	return a.store.save()
}

// accountView requires the caller to hold the store lock.
func (a *API) accountView(login string, user account) accountView {
	view := accountView{
		Profile: user.Profile, Orders: []orderSummary{}, Notifications: []notification{},
		OffersEnabled: !user.HideOffers,
	}
	for _, item := range a.store.db.Orders {
		if item.Login == login {
			view.Orders = append(view.Orders, orderSummary{receipt: item.Receipt, Date: item.CreatedAt, Lines: item.Lines})
		}
	}
	sort.Slice(view.Orders, func(i, j int) bool {
		x, y := view.Orders[i], view.Orders[j]
		if x.Date.Equal(y.Date) {
			return x.ID < y.ID
		}
		return x.Date.After(y.Date)
	})
	for _, item := range view.Orders {
		id := "order:" + item.ID
		view.Notifications = append(view.Notifications, notification{
			ID: id, Kind: "order", Title: "Заявка № " + item.ID + " сохранена",
			OrderID: item.ID, Date: &item.Date, Read: user.ReadNotifications[id],
		})
	}
	if view.OffersEnabled {
		offers := a.offers()
		for _, item := range offers {
			item.Read = user.ReadNotifications[item.ID]
			view.Notifications = append(view.Notifications, item)
		}
	}
	return view
}

func (a *API) offers() []notification {
	var offers []notification
	for id, item := range a.products {
		if drop, active := a.store.db.PriceDrops[id]; active {
			offers = append(offers, notification{
				ID: drop.ID, Kind: "offer", Title: "Цена снизилась: " + item.Title,
				ProductID: id, Price: &item.Price, OldPrice: &drop.OldPrice, Date: &drop.Date,
			})
			continue
		}
		oldPrice := 0
		for _, member := range item.Items {
			oldPrice += a.products[member].Price
		}
		if oldPrice > item.Price && len(item.Items) > 0 {
			offers = append(offers, notification{
				ID:   "bundle:" + id + ":" + strconv.Itoa(oldPrice) + ":" + strconv.Itoa(item.Price),
				Kind: "bundle", Title: "Экономия на комплекте: " + item.Title,
				ProductID: id, Price: &item.Price, OldPrice: &oldPrice,
			})
		}
	}
	sort.Slice(offers, func(i, j int) bool { return offers[i].ID < offers[j].ID })
	return offers
}

func (a *API) getAccount(w http.ResponseWriter, r *http.Request) {
	s := a.store
	s.mu.Lock()
	login := s.currentLogin(r)
	user, ok := s.db.Accounts[login]
	if !ok {
		s.mu.Unlock()
		respond(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	view := a.accountView(login, user)
	s.mu.Unlock()
	respond(w, http.StatusOK, view)
}

func (a *API) readNotifications(w http.ResponseWriter, r *http.Request) {
	var input struct {
		ID string `json:"id"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	a.updateAccount(w, r, func(login string, user *account) bool {
		view := a.accountView(login, *user)
		read := make(map[string]bool, len(view.Notifications)+len(user.ReadNotifications))
		for id, value := range user.ReadNotifications {
			read[id] = value
		}
		found := input.ID == "all"
		for _, item := range view.Notifications {
			if input.ID == "all" || input.ID == item.ID {
				read[item.ID] = true
				found = true
			}
		}
		if found {
			user.ReadNotifications = read
		}
		return found
	})
}

func (a *API) savePreferences(w http.ResponseWriter, r *http.Request) {
	var input struct {
		OffersEnabled *bool `json:"offersEnabled"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	if input.OffersEnabled == nil {
		reject(w, http.StatusBadRequest, "Выберите настройку уведомлений.")
		return
	}
	a.updateAccount(w, r, func(_ string, user *account) bool {
		user.HideOffers = !*input.OffersEnabled
		return true
	})
}

func (a *API) updateAccount(w http.ResponseWriter, r *http.Request, change func(string, *account) bool) {
	s := a.store
	s.mu.Lock()
	defer s.mu.Unlock()
	login := s.currentLogin(r)
	current, ok := s.db.Accounts[login]
	if !ok {
		reject(w, http.StatusUnauthorized, "Войдите в личный кабинет.")
		return
	}
	updated := current
	if !change(login, &updated) {
		reject(w, http.StatusNotFound, "Уведомление не найдено.")
		return
	}
	s.db.Accounts[login] = updated
	if err := s.save(); err != nil {
		s.db.Accounts[login] = current
		storageError(w, err)
		return
	}
	respond(w, http.StatusOK, a.accountView(login, updated))
}
