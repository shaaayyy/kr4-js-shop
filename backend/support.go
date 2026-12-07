package backend

import (
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

const supportCookie = "freq_support"
const supportHistoryLimit = 30

const supportGreeting = "Здравствуйте! Я автоматический консультант FREQ. Помогу найти товар, подобрать синтезатор по бюджету или проверить скидки. Попробуйте спросить: «Какой синтезатор выбрать до 90 тысяч рублей?»"

type supportLink struct {
	Label string `json:"label"`
	URL   string `json:"url"`
}

type supportReply struct {
	Text  string        `json:"text"`
	Links []supportLink `json:"links,omitempty"`
}

type supportExchange struct {
	ID       string       `json:"id"`
	Question string       `json:"question"`
	Reply    supportReply `json:"reply"`
}

type supportView struct {
	Greeting  string            `json:"greeting"`
	Exchanges []supportExchange `json:"exchanges"`
}

// supportKey requires the store lock. Guest history belongs to this browser;
// signed-in history belongs to the account and never includes guest messages.
func (s *store) supportKey(w http.ResponseWriter, r *http.Request) string {
	return s.visitorKey(w, r, supportCookie, "/api/support/")
}

func chatView(history []supportExchange) supportView {
	return supportView{Greeting: supportGreeting, Exchanges: append([]supportExchange{}, history...)}
}

func (a *API) getSupportChat(w http.ResponseWriter, r *http.Request) {
	s := a.store
	s.mu.Lock()
	view := chatView(s.db.SupportChats[s.supportKey(w, r)])
	s.mu.Unlock()
	respond(w, http.StatusOK, view)
}

func (a *API) sendSupportMessage(w http.ResponseWriter, r *http.Request) {
	var input struct {
		ID       string `json:"id"`
		Question string `json:"question"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	input.Question = strings.TrimSpace(input.Question)
	if !validHexToken(input.ID) || !validLength(input.Question, 1, 500) {
		reject(w, http.StatusBadRequest, "Введите вопрос длиной до 500 символов.")
		return
	}

	s := a.store
	s.mu.Lock()
	key := s.supportKey(w, r)
	history := s.db.SupportChats[key]
	for _, exchange := range history {
		if exchange.ID == input.ID {
			view := chatView(history)
			s.mu.Unlock()
			if exchange.Question != input.Question {
				reject(w, http.StatusConflict, "Отправьте изменённый вопрос заново.")
				return
			}
			respond(w, http.StatusOK, view)
			return
		}
	}
	start := max(0, len(history)-supportHistoryLimit+1)
	view := chatView(history[start:])
	view.Exchanges = append(view.Exchanges, supportExchange{
		ID: input.ID, Question: input.Question, Reply: a.answerSupport(input.Question),
	})
	s.db.SupportChats[key] = view.Exchanges
	if err := s.save(); err != nil {
		if history == nil {
			delete(s.db.SupportChats, key)
		} else {
			s.db.SupportChats[key] = history
		}
		s.mu.Unlock()
		storageError(w, err)
		return
	}
	s.mu.Unlock()
	respond(w, http.StatusCreated, view)
}

var (
	budgetPattern   = regexp.MustCompile(`(?:^|[^\pL])(?:до|бюджет[^0-9]{0,12}|не дороже|максимум)\s*([0-9][0-9 \x{00A0}\x{202F}]*)([,.][0-9]{1,2})?\s*(тыс|[kк])?`)
	supportContacts = supportLink{Label: "Связаться с магазином", URL: "contacts.html#feedback-title"}
	supportCatalog  = supportLink{Label: "Открыть каталог", URL: "catalog.html"}
)

func supportBudget(question string) int {
	match := budgetPattern.FindStringSubmatch(question)
	if match == nil {
		return 0
	}
	digits := strings.Join(strings.Fields(match[1]), "")
	amount, err := strconv.ParseFloat(digits+strings.ReplaceAll(match[2], ",", "."), 64)
	if err != nil || amount > 10_000_000 {
		return 0
	}
	if match[3] != "" {
		amount *= 1000
	}
	return int(amount)
}

func supportWords(text string) string {
	return " " + strings.Join(strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	}), " ") + " "
}

func productSupportLink(item product) supportLink {
	return supportLink{Label: item.Title + " · " + rubles(item.Price), URL: "product.html?id=" + item.ID}
}

func rubles(value int) string {
	text := strconv.Itoa(value)
	for i := len(text) - 3; i > 0; i -= 3 {
		text = text[:i] + "\u202f" + text[i:]
	}
	return text + " ₽"
}

// answerSupport reads offers while the caller holds the store lock.
func (a *API) answerSupport(question string) supportReply {
	q := strings.ReplaceAll(strings.ToLower(question), "ё", "е")
	words := supportWords(q)
	mentions := func(terms ...string) bool {
		for _, term := range terms {
			if strings.Contains(q, term) {
				return true
			}
		}
		return false
	}

	switch {
	case mentions("оператор", "человек", "позвон", "телефон", "связаться", "адрес", "часы работ", "телеграм", "telegram", "почт", "контакт"):
		return supportReply{"Телефон, почта, соцсети и часы работы указаны в разделе «Контакты». Сообщения из этого чата не передаются сотрудникам автоматически.", []supportLink{supportContacts}}
	case mentions("налич", "достав", "гаранти", "возврат", "оплат", "статус зак", "где мой"):
		return supportReply{"Наличие, доставку, оплату и гарантию уточните у магазина. Номер уже оформленного заказа можно найти в личном кабинете.", []supportLink{supportContacts}}
	case mentions("скид", "акци", "выгод", "снижен", "распродаж"):
		offers := a.offers()
		if len(offers) == 0 {
			return supportReply{"Сейчас в каталоге нет отмеченных снижений цен или выгодных комплектов. Уведомления об изменениях можно включить в личном кабинете.", []supportLink{supportCatalog}}
		}
		links := make([]supportLink, 0, min(3, len(offers)))
		for _, offer := range offers[:min(3, len(offers))] {
			link := productSupportLink(a.products[offer.ProductID])
			link.Label += " (экономия " + rubles(*offer.OldPrice-*offer.Price) + ")"
			links = append(links, link)
		}
		return supportReply{"Вот предложения из каталога, по которым сейчас можно сэкономить. В личном кабинете можно включить уведомления о новых скидках.", links}
	case mentions("midi", "миди", "подключ", "аудиоинтерфейс", "записать звук"):
		return supportReply{"Для записи звучания синтезатора подключите его аудиовыход к линейному входу аудиоинтерфейса. MIDI передаёт ноты и команды. Проверьте разъёмы вашей модели в карточке товара и руководстве производителя.", []supportLink{supportCatalog}}
	case mentions("fl studio", "фл студ", "vst", "установ", "совмест", "macos", "windows"):
		return supportReply{"Для плагинов проверьте формат VST3 и системные требования у производителя. В FL Studio откройте Options → Manage plugins → Find installed plugins, чтобы найти установленный плагин.", []supportLink{supportCatalog}}
	case mentions("корзин", "оформ", "заявк", "заказ"):
		return supportReply{"Нажмите «В корзину» на карточке товара и заполните форму оформления. Номер сохранённого заказа доступен в личном кабинете, если вы оформили его после входа.", []supportLink{{Label: "Перейти к оформлению", URL: "order.html"}}}
	}

	items := make([]product, 0, len(a.products))
	for _, item := range a.products {
		items = append(items, item)
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].Price == items[j].Price {
			return items[i].ID < items[j].ID
		}
		return items[i].Price < items[j].Price
	})
	var models, brands []product
	for _, item := range items {
		brand := supportWords(item.Brand)
		model := supportWords(strings.TrimPrefix(item.Title, item.Brand+" "))
		if strings.Contains(words, supportWords(item.Title)) || len(strings.TrimSpace(model)) >= 4 && strings.Contains(words, model) && model != brand {
			models = append(models, item)
		}
		if item.Brand != "" && strings.Contains(words, brand) {
			brands = append(brands, item)
		}
	}
	budget := supportBudget(q)
	if len(models) == 1 && budget == 0 {
		item := models[0]
		return supportReply{fmt.Sprintf("%s. %s. Цена в каталоге: %s.", item.Title, item.Description, rubles(item.Price)), []supportLink{productSupportLink(item)}}
	}
	if len(models) > 0 || len(brands) > 0 || budget > 0 || mentions("синт", "клавиш", "полифон", "подоб", "выбрат", "сравн", "плагин", "эмуляц", "бандл", "комплект") {
		category := "hardware"
		if mentions("бандл", "комплект") {
			category = "bundle"
		} else if mentions("плагин", "эмуляц") {
			category = "effect"
		}
		if len(models) > 0 {
			items, category = models, ""
		} else if len(brands) > 0 {
			items = brands
			if !mentions("синт", "клавиш", "плагин", "эмуляц", "бандл", "комплект") {
				category = ""
			}
		}
		var links []supportLink
		for _, item := range items {
			if (category == "" || item.Category == category) && (budget == 0 || item.Price <= budget) {
				links = append(links, productSupportLink(item))
				if len(links) == 3 {
					break
				}
			}
		}
		if len(links) == 0 {
			text := "В каталоге нет позиций с такими условиями. Попробуйте изменить бюджет или указать другой бренд."
			return supportReply{text, []supportLink{supportCatalog}}
		}
		text := "Вот позиции из каталога. Откройте карточку, чтобы посмотреть характеристики."
		if budget > 0 {
			text = "Вот подходящие позиции до " + rubles(budget) + ". Начал с самых доступных."
		}
		return supportReply{text, links}
	}
	return supportReply{"Уточните название товара или бюджет. Я отвечаю на вопросы о каталоге, скидках и оформлении. По другим вопросам можно связаться с магазином.", []supportLink{supportContacts}}
}
