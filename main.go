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
	addr := flag.String("addr", "127.0.0.1:8084", "loopback address for the local storefront")
	data := flag.String("data", ".freq-data/store.json", "path to the local database file")
	flag.Parse()

	host, _, err := net.SplitHostPort(*addr)
	if err != nil || (host != "localhost" && !net.ParseIP(host).IsLoopback()) {
		log.Fatal("use a loopback address, for example 127.0.0.1:8084")
	}
	api, err := backend.New(*data)
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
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
