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
	Address   string     `json:"address,omitempty"`
	PromoCode string     `json:"promoCode,omitempty"`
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
	ID string `json:"id"`
	orderPricing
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
	input.Address = strings.TrimSpace(input.Address)
	input.PromoCode = strings.ToUpper(strings.TrimSpace(input.PromoCode))
	input.Comment = strings.TrimSpace(input.Comment)
	switch {
	case !requestIDPattern.MatchString(input.RequestID):
		reject(w, http.StatusBadRequest, "Не удалось создать номер запроса. Обновите страницу и попробуйте снова.")
		return
	case !validLength(input.Name, 2, 100):
		reject(w, http.StatusBadRequest, "Имя должно содержать от 2 до 100 символов.")
		return
	case !validEmail(input.Email):
		reject(w, http.StatusBadRequest, "Введите корректный адрес электронной почты.")
		return
	case input.Phone != "" && !phonePattern.MatchString(input.Phone):
		reject(w, http.StatusBadRequest, "Введите телефон в формате +7 (999) 123-45-67.")
		return
	case !validLength(input.Comment, 0, 1000):
		reject(w, http.StatusBadRequest, "Комментарий не должен быть длиннее 1000 символов.")
		return
	}
	if _, err := time.Parse(time.DateOnly, input.Date); input.Date != "" && err != nil {
		reject(w, http.StatusBadRequest, "Проверьте дату связи.")
		return
	}
	switch input.Purpose {
	case "", "Оформление заказа", "Выбор оборудования", "Подключение и совместимость":
	default:
		reject(w, http.StatusBadRequest, "Укажите, с чем нужна помощь.")
		return
	}
	price, lines, hasHardware, err := a.priceOrder(input.Items, input.PromoCode)
	if err != nil {
		reject(w, http.StatusBadRequest, err.Error())
		return
	}
	if hasHardware {
		if !validLength(input.City, 1, 120) {
			reject(w, http.StatusBadRequest, "Укажите город доставки аппаратуры.")
			return
		}
		if !validLength(input.Address, 3, 240) {
			reject(w, http.StatusBadRequest, "Укажите адрес доставки аппаратуры.")
			return
		}
	} else {
		input.City, input.Address = "", ""
	}

	s := a.store
	s.mu.Lock()
	defer s.mu.Unlock()
	login := s.currentLogin(r)
	if previous, exists := s.db.Orders[input.RequestID]; exists {
		if previous.Login != login || !reflect.DeepEqual(previous.Input, input) {
			reject(w, http.StatusConflict, "Этот заказ уже оформлен с другими данными.")
			return
		}
		respond(w, http.StatusOK, previous.Receipt)
		return
	}
	confirmation := receipt{ID: strings.ToUpper(hex.EncodeToString(randomBytes(8))), orderPricing: price}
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
