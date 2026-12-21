// Package config resolves and persists the endpoint and admin token.
package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

const (
	EnvEndpoint = "CHIMEIN_ENDPOINT"
	EnvToken    = "CHIMEIN_TOKEN"
)

type Config struct {
	Endpoint string `json:"endpoint"`
	Token    string `json:"token"`
}

// Source is the environment a configuration is resolved from. Both fields are
// injectable so tests never read the real environment or home directory.
type Source struct {
	Getenv        func(string) string
	UserConfigDir func() (string, error)
}

func (s Source) Path() (string, error) {
	// os.UserConfigDir only honors XDG_CONFIG_HOME on some platforms (not on
	// macOS or Windows), so it is checked here first. The XDG spec says
	// relative values are invalid and must be ignored.
	if dir := s.Getenv("XDG_CONFIG_HOME"); filepath.IsAbs(dir) {
		return filepath.Join(dir, "chimein", "config.json"), nil
	}
	dir, err := s.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("locate config directory: %w", err)
	}
	return filepath.Join(dir, "chimein", "config.json"), nil
}

// Resolve applies the precedence flag > environment > config file to each
// value independently. The file is only read when a needed value is still
// missing, so a broken file cannot get in the way of explicit settings.
func (s Source) Resolve(flagEndpoint, flagToken string, needToken bool) (Config, error) {
	cfg := Config{
		Endpoint: firstNonEmpty(flagEndpoint, s.Getenv(EnvEndpoint)),
		Token:    firstNonEmpty(flagToken, s.Getenv(EnvToken)),
	}
	if cfg.Endpoint == "" || (needToken && cfg.Token == "") {
		if path, err := s.Path(); err == nil {
			file, err := Load(path)
			if err != nil {
				return Config{}, err
			}
			cfg.Endpoint = firstNonEmpty(cfg.Endpoint, file.Endpoint)
			cfg.Token = firstNonEmpty(cfg.Token, file.Token)
		}
	}
	if cfg.Endpoint != "" {
		endpoint, err := NormalizeEndpoint(cfg.Endpoint)
		if err != nil {
			return Config{}, err
		}
		cfg.Endpoint = endpoint
	}
	return cfg, nil
}

// Load reads the config file. A missing file is not an error.
func Load(path string) (Config, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Config{}, nil
	}
	if err != nil {
		return Config{}, fmt.Errorf("read config: %w", err)
	}
	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Config{}, fmt.Errorf("parse config %s: %w", path, err)
	}
	cfg.Endpoint = strings.TrimSpace(cfg.Endpoint)
	cfg.Token = strings.TrimSpace(cfg.Token)
	return cfg, nil
}

func Save(path string, cfg Config) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create config directory: %w", err)
	}
	// MkdirAll leaves the mode of an existing directory untouched.
	if err := os.Chmod(dir, 0o700); err != nil {
		return fmt.Errorf("secure config directory: %w", err)
	}
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	data = append(data, '\n')

	// A temp file plus rename guarantees the token never sits in a file with
	// the wider mode of a pre-existing config, and never leaves it half written.
	tmp, err := os.CreateTemp(dir, ".config-*.json")
	if err != nil {
		return fmt.Errorf("write config: %w", err)
	}
	defer os.Remove(tmp.Name())
	if err := tmp.Chmod(0o600); err != nil {
		tmp.Close()
		return fmt.Errorf("write config: %w", err)
	}
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return fmt.Errorf("write config: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("write config: %w", err)
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("write config: %w", err)
	}
	return nil
}

func NormalizeEndpoint(raw string) (string, error) {
	trimmed := strings.TrimRight(strings.TrimSpace(raw), "/")
	if trimmed == "" {
		return "", errors.New("endpoint is empty")
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return "", fmt.Errorf("invalid endpoint %q: %w", raw, err)
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return "", fmt.Errorf("invalid endpoint %q: must start with http:// or https://", raw)
	}
	if u.Host == "" {
		return "", fmt.Errorf("invalid endpoint %q: missing host", raw)
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return "", fmt.Errorf("invalid endpoint %q: must not contain a query or fragment", raw)
	}
	return trimmed, nil
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v = strings.TrimSpace(v); v != "" {
			return v
		}
	}
	return ""
}
