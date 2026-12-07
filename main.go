package main

import (
	"embed"
	"flag"
	"log"
	"net"
	"net/http"
	"time"

	"freq-shop/backend"
)

//go:embed *.html css js images lighthouse robots.txt sitemap.xml
var site embed.FS

func main() {
	addr := flag.String("addr", "127.0.0.1:8084", "HTTP listen address")
	data := flag.String("data", ".freq-data/store.json", "path to the local database file")
	behindHTTPS := flag.Bool("behind-https", false, "serve behind a trusted HTTPS reverse proxy")
	flag.Parse()

	host, _, err := net.SplitHostPort(*addr)
	if err != nil {
		log.Fatal(err)
	}
	if host != "localhost" && !net.ParseIP(host).IsLoopback() && !*behindHTTPS {
		log.Fatal("use a loopback address, or configure a trusted HTTPS reverse proxy and pass -behind-https")
	}
	api, err := backend.NewWithOptions(*data, backend.Options{SecureCookies: *behindHTTPS})
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	api.Register(mux)
	mux.Handle("/", http.FileServerFS(site))

	server := &http.Server{
		Addr:              *addr,
		Handler:           http.NewCrossOriginProtection().Handler(mux),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	log.Printf("FREQ: http://%s", *addr)
	log.Fatal(server.ListenAndServe())
}
