// The launcher opens the bundled offline site. A stable path keeps the
// browser's local project store available when the download is moved.
package main

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
)

func prepare() (string, error) {
	content, err := site()
	if err != nil {
		return "", err
	}
	base, err := dataDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "CosyRoomAI", "web")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	dest := filepath.Join(dir, "index.html")
	previous, err := os.ReadFile(dest)
	if err == nil && bytes.Equal(previous, content) {
		return dest, nil
	}
	if err != nil && !os.IsNotExist(err) {
		return "", err
	}

	out, err := os.CreateTemp(dir, "update-*")
	if err != nil {
		return "", err
	}
	defer os.Remove(out.Name())
	_, writeErr := out.Write(content)
	closeErr := out.Close()
	if writeErr != nil {
		return "", writeErr
	}
	if closeErr != nil {
		return "", closeErr
	}
	if err := os.Rename(out.Name(), dest); err != nil {
		return "", err
	}
	return dest, nil
}

func main() {
	check := len(os.Args) == 2 && os.Args[1] == "--prepare-only"
	path, err := prepare()
	if err == nil && !check {
		err = openPage(path)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		if !check {
			showError()
		}
		os.Exit(1)
	}
}
