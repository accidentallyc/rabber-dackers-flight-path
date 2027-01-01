// Flight Path: a local server that plays the commits of a branch as onion diffs.
//
//	flight-path [-port 4400] [repo folder]
package main

import (
	"context"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"strconv"
	"time"

	"flightpath/git"
	"flightpath/github"
	"flightpath/patch"
	"flightpath/web"
)

func main() {
	port := flag.Int("port", 4400, "the port of the page")
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: flight-path [-port 4400] [repo folder]")
		flag.PrintDefaults()
	}
	flag.Parse()
	folder := "."
	if flag.NArg() > 0 {
		folder = flag.Arg(0)
	}
	if err := serve(folder, *port); err != nil {
		fmt.Fprintln(os.Stderr, "flight-path:", err)
		os.Exit(1)
	}
}

func serve(folder string, port int) error {
	repo, err := git.Open(context.Background(), folder)
	if err != nil {
		return err
	}
	patch.RemoveLeftovers()
	// Only this computer can reach it, because it shows private code.
	listener, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		return err
	}
	fmt.Printf("Reviewing %s\nOpen http://%s\nPress Ctrl+C to stop\n", repo.Folder, listener.Addr())
	server := http.Server{Handler: web.Handler(repo, github.Client{API: github.Gh{Folder: repo.Folder}}), ReadHeaderTimeout: 10 * time.Second}
	return server.Serve(listener)
}
