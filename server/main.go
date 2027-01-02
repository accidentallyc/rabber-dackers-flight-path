// Flight Path: a local server that plays the commits of a branch as onion diffs.
//
//	flight-path [-port 4500] [repo folder]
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
	"flightpath/session"
	"flightpath/web"
)

// anyOpenPort lets the system pick, so that several repositories can be reviewed at the same time.
const anyOpenPort = 0

func main() {
	port := flag.Int("port", anyOpenPort, "the port of the page (default: a random open port)")
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: flight-path [-port 4500] [repo folder]")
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
	sessions, err := session.For(repo.Folder)
	if err != nil {
		return err
	}
	patch.RemoveLeftovers()
	// Only this computer can reach it, because it shows private code.
	listener, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		return err
	}
	openPort := listener.Addr().(*net.TCPAddr).Port
	fmt.Printf("Reviewing %s\nOpen http://localhost:%d\nPress Ctrl+C to stop\n", repo.Folder, openPort)
	server := http.Server{Handler: web.Handler(repo, github.Client{API: github.Gh{Folder: repo.Folder}}, sessions), ReadHeaderTimeout: 10 * time.Second}
	return server.Serve(listener)
}
