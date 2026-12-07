package backend

import (
	"fmt"
	"net/http"
	"strings"
)

type orderPricing struct {
	Subtotal  int    `json:"subtotal,omitempty"`
	Discount  int    `json:"discount,omitempty"`
	PromoCode string `json:"promoCode,omitempty"`
	Total     int    `json:"total"`
}

type promoRule struct {
	percent  int
	category string
}

var promoCodes = map[string]promoRule{
	"FREQ10":   {percent: 10},
	"PLUGIN15": {percent: 15, category: "digital"},
	"GEAR5":    {percent: 5, category: "hardware"},
}

func (a *API) priceOrder(items []cartItem, code string) (orderPricing, []orderLine, bool, error) {
	var price orderPricing
	if len(items) == 0 {
		return price, nil, false, fmt.Errorf("Корзина пуста. Добавьте товар перед оформлением заказа.")
	}
	if len(items) > len(a.products) {
		return price, nil, false, fmt.Errorf("В корзине слишком много позиций.")
	}
	lines := make([]orderLine, 0, len(items))
	seen := make(map[string]bool, len(items))
	hardware, digital := 0, 0
	for _, item := range items {
		product, exists := a.products[item.ProductID]
		if !exists || seen[item.ProductID] || item.Quantity < 1 || item.Quantity > 99 {
			return price, nil, false, fmt.Errorf("Проверьте состав корзины: товар должен существовать, а количество — быть от 1 до 99.")
		}
		seen[item.ProductID] = true
		amount := product.Price * item.Quantity
		if product.Category == "hardware" {
			hardware += amount
		} else {
			digital += amount
		}
		lines = append(lines, orderLine{cartItem: item, Title: product.Title, UnitPrice: product.Price})
	}
	price.Subtotal = hardware + digital
	price.Total = price.Subtotal
	code = strings.ToUpper(strings.TrimSpace(code))
	if code == "" {
		return price, lines, hardware > 0, nil
	}
	rule, exists := promoCodes[code]
	if !exists {
		return price, nil, false, fmt.Errorf("Промокод не найден. Проверьте написание.")
	}
	eligible := price.Subtotal
	switch rule.category {
	case "hardware":
		eligible = hardware
		if eligible == 0 {
			return price, nil, false, fmt.Errorf("Промокод GEAR5 действует только на аппаратуру.")
		}
	case "digital":
		eligible = digital
		if eligible == 0 {
			return price, nil, false, fmt.Errorf("Промокод PLUGIN15 действует только на цифровые плагины и наборы.")
		}
	}
	price.PromoCode = code
	price.Discount = (eligible*rule.percent + 50) / 100
	price.Total -= price.Discount
	return price, lines, hardware > 0, nil
}

func (a *API) quoteOrder(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Items     []cartItem `json:"items"`
		PromoCode string     `json:"promoCode"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	if strings.TrimSpace(input.PromoCode) == "" {
		reject(w, http.StatusBadRequest, "Введите промокод.")
		return
	}
	price, _, _, err := a.priceOrder(input.Items, input.PromoCode)
	if err != nil {
		reject(w, http.StatusBadRequest, err.Error())
		return
	}
	respond(w, http.StatusOK, price)
}
