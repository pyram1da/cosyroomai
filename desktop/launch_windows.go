package main

import (
	_ "embed"
	"errors"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

//go:embed CosyRoomAI.html
var page []byte

func site() ([]byte, error) { return page, nil }

func dataDir() (string, error) {
	dir := os.Getenv("LOCALAPPDATA")
	if !filepath.IsAbs(dir) {
		return "", errors.New("LOCALAPPDATA unavailable")
	}
	return dir, nil
}

func openPage(path string) error {
	// Prefer a separate app window. Do not start a web server or change
	// browser settings. Fall back to the system's HTML file association.
	uri := (&url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(path)}).String()
	for _, root := range []string{"ProgramFiles(x86)", "ProgramFiles"} {
		dir := os.Getenv(root)
		if !filepath.IsAbs(dir) {
			continue
		}
		edge := filepath.Join(dir, "Microsoft", "Edge", "Application", "msedge.exe")
		if err := exec.Command(edge, "--app="+uri).Start(); err == nil {
			return nil
		}
	}
	file, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	shell := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	code, _, _ := shell.Call(0, 0, uintptr(unsafe.Pointer(file)), 0, 0, 1)
	if code <= 32 {
		return errors.New("failed to open HTML file")
	}
	return nil
}

func showError() {
	msg, _ := syscall.UTF16PtrFromString("Не удалось открыть приложение. Скачайте CosyRoomAI.html со страницы релиза и откройте в браузере.")
	title, _ := syscall.UTF16PtrFromString("Cosy Room AI")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 16)
}
