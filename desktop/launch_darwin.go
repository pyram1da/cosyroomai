package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

func site() ([]byte, error) {
	bin, err := os.Executable()
	if err != nil {
		return nil, err
	}
	return os.ReadFile(filepath.Join(filepath.Dir(bin), "..", "Resources", "CosyRoomAI.html"))
}

func dataDir() (string, error) { return os.UserConfigDir() }

func openPage(path string) error {
	return exec.Command("/usr/bin/open", path).Run()
}

func showError() {
	// Fixed text only. No path or other user input is interpreted as script.
	_ = exec.Command("/usr/bin/osascript", "-e", `display alert "Cosy Room AI" message "Не удалось открыть приложение. Скачайте CosyRoomAI.html со страницы релиза и откройте в браузере."`).Run()
}
