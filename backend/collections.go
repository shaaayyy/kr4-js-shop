package backend

import (
	"net/http"
	"slices"
)

const collectionsCookie = "freq_collections"
const comparisonLimit = 3

type savedCollections struct {
	Favorites  []string `json:"favorites"`
	Comparison []string `json:"comparison"`
}

type comparisonRow struct {
	Label     string   `json:"label"`
	Values    []string `json:"values"`
	Different bool     `json:"different"`
}

type collectionsView struct {
	savedCollections
	Products []product       `json:"products"`
	Rows     []comparisonRow `json:"rows"`
}

func (a *API) collectionsView(saved savedCollections) collectionsView {
	view := collectionsView{
		savedCollections: savedCollections{Favorites: []string{}, Comparison: []string{}},
		Products:         []product{}, Rows: []comparisonRow{},
	}
	for _, id := range saved.Favorites {
		if _, ok := a.products[id]; ok {
			view.Favorites = append(view.Favorites, id)
		}
	}
	for _, id := range saved.Comparison {
		if item, ok := a.products[id]; ok {
			view.Comparison = append(view.Comparison, id)
			view.Products = append(view.Products, item)
		}
	}
	if len(view.Products) == 0 {
		return view
	}
	spec := func(label string) func(product) string {
		return func(item product) string {
			for _, pair := range item.Specs {
				if pair[0] == label {
					return pair[1]
				}
			}
			return ""
		}
	}
	fields := []struct {
		label string
		value func(product) string
	}{
		{"Цена", func(p product) string { return rubles(p.Price) }},
		{"Производитель", func(p product) string { return p.Brand }},
		{"Тип", func(p product) string { return p.Type }},
		{"Назначение", func(p product) string { return p.Description }},
		{"Клавиатура", spec("Клавиатура")},
		{"Полифония", spec("Полифония")},
		{"Звуковой движок", spec("Звуковой движок")},
		{"Подключение", spec("Подключение")},
		{"Аппаратный прототип", func(p product) string { return p.Prototype }},
	}
	for _, field := range fields {
		row := comparisonRow{Label: field.label}
		hasValue := false
		for _, item := range view.Products {
			value := field.value(item)
			if value == "" {
				value = "—"
			} else {
				hasValue = true
			}
			if len(row.Values) > 0 && value != row.Values[0] {
				row.Different = true
			}
			row.Values = append(row.Values, value)
		}
		if hasValue {
			view.Rows = append(view.Rows, row)
		}
	}
	return view
}

func (a *API) getCollections(w http.ResponseWriter, r *http.Request) {
	s := a.store
	s.mu.Lock()
	saved := s.db.Collections[s.visitorKey(w, r, collectionsCookie, "/api/collections")]
	s.mu.Unlock()
	respond(w, http.StatusOK, a.collectionsView(saved))
}

func (a *API) updateCollections(w http.ResponseWriter, r *http.Request) {
	var input struct {
		List   string   `json:"list"`
		Action string   `json:"action"`
		ID     string   `json:"id,omitempty"`
		IDs    []string `json:"ids,omitempty"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	if input.List != "favorites" && input.List != "comparison" {
		reject(w, http.StatusBadRequest, "Неизвестный список.")
		return
	}
	if (input.Action == "add" || input.Action == "remove") && a.products[input.ID].ID == "" {
		reject(w, http.StatusBadRequest, "Товар не найден.")
		return
	}
	s := a.store
	s.mu.Lock()
	defer s.mu.Unlock()
	key := s.visitorKey(w, r, collectionsCookie, "/api/collections")
	original, existed := s.db.Collections[key]
	saved := a.collectionsView(original).savedCollections
	list := &saved.Favorites
	if input.List == "comparison" {
		list = &saved.Comparison
	}
	switch input.Action {
	case "add":
		if !slices.Contains(*list, input.ID) {
			if input.List == "comparison" && len(*list) >= comparisonLimit {
				reject(w, http.StatusConflict, "Можно сравнить не больше трёх товаров.")
				return
			}
			*list = append(*list, input.ID)
		}
	case "remove":
		*list = slices.DeleteFunc(*list, func(id string) bool { return id == input.ID })
	case "clear":
		*list = nil
	case "import":
		if input.List != "favorites" || len(input.IDs) > len(a.products) {
			reject(w, http.StatusBadRequest, "Некорректный список избранного.")
			return
		}
		for _, id := range input.IDs {
			if item, ok := a.products[id]; ok && !slices.Contains(*list, id) {
				*list = append(*list, item.ID)
			}
		}
	default:
		reject(w, http.StatusBadRequest, "Неизвестное действие.")
		return
	}
	if !slices.Equal(original.Favorites, saved.Favorites) || !slices.Equal(original.Comparison, saved.Comparison) {
		s.db.Collections[key] = saved
		if err := s.save(); err != nil {
			if existed {
				s.db.Collections[key] = original
			} else {
				delete(s.db.Collections, key)
			}
			storageError(w, err)
			return
		}
	}
	respond(w, http.StatusOK, a.collectionsView(saved))
}
