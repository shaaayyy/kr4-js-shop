package backend

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type profile struct {
	Login string `json:"login"`
	Email string `json:"email"`
}

type account struct {
	Profile           profile         `json:"profile"`
	Salt              []byte          `json:"salt"`
	Hash              []byte          `json:"hash"`
	HideOffers        bool            `json:"hideOffers,omitempty"`
	ReadNotifications map[string]bool `json:"readNotifications,omitempty"`
}

type session struct {
	Login   string
	Expires time.Time
}

type database struct {
	Collections  map[string]savedCollections  `json:"collections,omitempty"`
	SupportChats map[string][]supportExchange `json:"supportChats,omitempty"`
	Accounts     map[string]account           `json:"accounts"`
	Orders       map[string]order             `json:"orders"`
	Prices       map[string]int               `json:"prices,omitempty"`
	PriceDrops   map[string]priceDrop         `json:"priceDrops,omitempty"`
}

type store struct {
	secureCookies bool
	mu            sync.Mutex
	path          string
	db            database
	sessions      map[string]session
}

func openStore(path string) (*store, error) {
	s := &store{path: path, sessions: make(map[string]session)}
	bytes, err := os.ReadFile(path)
	if err == nil {
		if err := json.Unmarshal(bytes, &s.db); err != nil {
			return nil, err
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	if s.db.Accounts == nil {
		s.db.Accounts = make(map[string]account)
	}
	if s.db.Orders == nil {
		s.db.Orders = make(map[string]order)
	}
	if s.db.SupportChats == nil {
		s.db.SupportChats = make(map[string][]supportExchange)
	}
	if s.db.Collections == nil {
		s.db.Collections = make(map[string]savedCollections)
	}
	return s, nil
}

// save requires the caller to hold mu. The previous file is kept until the new snapshot is complete.
func (s *store) save() error {
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	file, err := os.CreateTemp(dir, ".freq-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	if err := json.NewEncoder(file).Encode(s.db); err != nil {
		return err
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), s.path)
}
