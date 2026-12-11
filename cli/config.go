package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

const defaultURL = "https://i.nenadmarinkovic.com"

type Config struct {
	URL   string `json:"url"`
	Token string `json:"token"`
}

func configPath() (string, error) {
	if dir := os.Getenv("XDG_CONFIG_HOME"); dir != "" {
		return filepath.Join(dir, "i", "config.json"), nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(home, ".config", "i", "config.json"), nil
}

func loadConfig() (Config, error) {
	var cfg Config
	if path, err := configPath(); err == nil {
		if data, err := os.ReadFile(path); err == nil {
			if err := json.Unmarshal(data, &cfg); err != nil {
				return cfg, errors.New("config file is not valid JSON: " + path)
			}
		}
	}
	if v := os.Getenv("I_URL"); v != "" {
		cfg.URL = v
	}
	if v := os.Getenv("I_TOKEN"); v != "" {
		cfg.Token = v
	}
	if cfg.URL == "" {
		cfg.URL = defaultURL
	}
	cfg.URL = strings.TrimRight(cfg.URL, "/")
	if cfg.Token == "" {
		return cfg, errors.New("not signed in: run `i login` or set I_TOKEN")
	}
	return cfg, nil
}

func saveConfig(cfg Config) (string, error) {
	path, err := configPath()
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return "", err
	}
	data, _ := json.MarshalIndent(cfg, "", "  ")
	return path, os.WriteFile(path, append(data, '\n'), 0o600)
}
