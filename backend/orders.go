package backend

import (
	"encoding/hex"
	"net/http"
	"reflect"
	"regexp"
	"strings"
	"time"
)

type cartItem struct {
	ProductID string `json:"productId"`
	Quantity  int    `json:"quantity"`
}

type orderInput struct {
	RequestID string     `json:"requestId"`
	Name      string     `json:"name"`
	Email     string     `json:"email"`
	Phone     string     `json:"phone"`
	City      string     `json:"city"`
	Date      string     `json:"date"`
	Purpose   string     `json:"purpose"`
	Comment   string     `json:"comment"`
	Items     []cartItem `json:"items"`
}

type orderLine struct {
	cartItem
	Title     string `json:"title"`
	UnitPrice int    `json:"unitPrice"`
}

type receipt struct {
	ID    string `json:"id"`
	Total int    `json:"total"`
}

type order struct {
	Receipt   receipt     `json:"receipt"`
	Input     orderInput  `json:"input"`
	Lines     []orderLine `json:"lines"`
	Login     string      `json:"login,omitempty"`
	CreatedAt time.Time   `json:"createdAt"`
}

var requestIDPattern = regexp.MustCompile(`^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$`)
var phonePattern = regexp.MustCompile(`^[+0-9 ()-]{7,22}$`)

func (a *API) createOrder(w http.ResponseWriter, r *http.Request) {
	var input orderInput
	if !readJSON(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Email = strings.TrimSpace(input.Email)
	input.Phone = strings.TrimSpace(input.Phone)
	input.City = strings.TrimSpace(input.City)
	input.Comment = strings.TrimSpace(input.Comment)
	if !requestIDPattern.MatchString(input.RequestID) || !validLength(input.Name, 2, 100) ||
		!validEmail(input.Email) || !validLength(input.City, 0, 120) ||
		!validLength(input.Comment, 0, 1000) ||
		(input.Phone != "" && !phonePattern.MatchString(input.Phone)) {
		reject(w, http.StatusBadRequest, "Проверьте контактные данные заявки.")
		return
	}
	if _, err := time.Parse(time.DateOnly, input.Date); input.Date != "" && err != nil {
		reject(w, http.StatusBadRequest, "Проверьте дату связи.")
		return
	}
	switch input.Purpose {
	case "Оформление заказа", "Выбор оборудования", "Подключение и совместимость":
	default:
		reject(w, http.StatusBadRequest, "Укажите, с чем нужна помощь.")
		return
	}
	if len(input.Items) > len(a.products) {
		reject(w, http.StatusBadRequest, "Проверьте состав корзины.")
		return
	}

	lines := make([]orderLine, 0, len(input.Items))
	seen := make(map[string]bool, len(input.Items))
	total := 0
	for _, item := range input.Items {
		product, exists := a.products[item.ProductID]
		if !exists || seen[item.ProductID] || item.Quantity < 1 || item.Quantity > 99 {
			reject(w, http.StatusBadRequest, "Проверьте состав корзины.")
			return
		}
		if product.Category == "hardware" && input.City == "" {
			reject(w, http.StatusBadRequest, "Укажите город доставки аппаратуры.")
			return
		}
		seen[item.ProductID] = true
		total += product.Price * item.Quantity
		lines = append(lines, orderLine{cartItem: item, Title: product.Title, UnitPrice: product.Price})
	}

	s := a.store
	s.mu.Lock()
	defer s.mu.Unlock()
	login := s.currentLogin(r)
	if previous, exists := s.db.Orders[input.RequestID]; exists {
		if previous.Login != login || !reflect.DeepEqual(previous.Input, input) {
			reject(w, http.StatusConflict, "Эта заявка уже обработана с другими данными.")
			return
		}
		respond(w, http.StatusOK, previous.Receipt)
		return
	}
	confirmation := receipt{ID: strings.ToUpper(hex.EncodeToString(randomBytes(8))), Total: total}
	s.db.Orders[input.RequestID] = order{
		Receipt: confirmation, Input: input, Lines: lines, Login: login, CreatedAt: time.Now().UTC(),
	}
	if err := s.save(); err != nil {
		delete(s.db.Orders, input.RequestID)
		storageError(w, err)
		return
	}
	respond(w, http.StatusCreated, confirmation)
}
