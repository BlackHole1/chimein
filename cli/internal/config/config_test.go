package config

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func source(env map[string]string, userDir string) Source {
	return Source{
		Getenv: func(key string) string { return env[key] },
		UserConfigDir: func() (string, error) {
			if userDir == "" {
				return "", errors.New("no home")
			}
			return userDir, nil
		},
	}
}

func TestPath(t *testing.T) {
	xdg := t.TempDir()
	user := t.TempDir()
	tests := []struct {
		name    string
		env     map[string]string
		userDir string
		want    string
		wantErr bool
	}{
		{"xdg wins", map[string]string{"XDG_CONFIG_HOME": xdg}, user, filepath.Join(xdg, "chimein", "config.json"), false},
		{"falls back to user config dir", nil, user, filepath.Join(user, "chimein", "config.json"), false},
		{"relative xdg is ignored", map[string]string{"XDG_CONFIG_HOME": "relative/dir"}, user, filepath.Join(user, "chimein", "config.json"), false},
		{"no directory at all", nil, "", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := source(tt.env, tt.userDir).Path()
			if (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("Path() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestSaveAndLoad(t *testing.T) {
	path := filepath.Join(t.TempDir(), "nested", "chimein", "config.json")
	want := Config{Endpoint: "https://comments.example.com", Token: "s3cret"}
	if err := Save(path, want); err != nil {
		t.Fatal(err)
	}
	got, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Errorf("Load() = %+v, want %+v", got, want)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{`"endpoint"`, `"token"`} {
		if !strings.Contains(string(data), key) {
			t.Errorf("config file %s lacks key %s", data, key)
		}
	}
	entries, err := os.ReadDir(filepath.Dir(path))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 {
		t.Errorf("config directory holds %d entries, want only config.json", len(entries))
	}
}

func TestSavePermissions(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permission bits are not available on Windows")
	}
	tests := []struct {
		name  string
		setup func(t *testing.T, path string)
	}{
		{"fresh directory", func(t *testing.T, path string) {}},
		{"existing loose directory and file", func(t *testing.T, path string) {
			if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(`{"endpoint":"https://old.example.com","token":"old"}`), 0o644); err != nil {
				t.Fatal(err)
			}
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "chimein", "config.json")
			tt.setup(t, path)
			if err := Save(path, Config{Endpoint: "https://comments.example.com", Token: "new"}); err != nil {
				t.Fatal(err)
			}
			assertMode(t, path, 0o600)
			assertMode(t, filepath.Dir(path), 0o700)
			got, err := Load(path)
			if err != nil {
				t.Fatal(err)
			}
			if got.Token != "new" {
				t.Errorf("token = %q, want the newly saved one", got.Token)
			}
		})
	}
}

func assertMode(t *testing.T, path string, want os.FileMode) {
	t.Helper()
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := info.Mode().Perm(); got != want {
		t.Errorf("%s has mode %o, want %o", path, got, want)
	}
}

func TestLoad(t *testing.T) {
	dir := t.TempDir()
	broken := filepath.Join(dir, "broken.json")
	if err := os.WriteFile(broken, []byte("{not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Load(broken); err == nil {
		t.Error("Load of malformed file: want error")
	}
	cfg, err := Load(filepath.Join(dir, "missing.json"))
	if err != nil || cfg != (Config{}) {
		t.Errorf("Load of missing file = %+v, %v; want zero config and no error", cfg, err)
	}
}

func TestResolvePrecedence(t *testing.T) {
	const (
		fileEndpoint = "https://file.example.com"
		envEndpoint  = "https://env.example.com"
		flagEndpoint = "https://flag.example.com"
	)
	tests := []struct {
		name         string
		file         *Config
		env          map[string]string
		flagEndpoint string
		flagToken    string
		want         Config
	}{
		{
			name: "file only",
			file: &Config{Endpoint: fileEndpoint, Token: "file-token"},
			want: Config{Endpoint: fileEndpoint, Token: "file-token"},
		},
		{
			name: "env beats file",
			file: &Config{Endpoint: fileEndpoint, Token: "file-token"},
			env:  map[string]string{EnvEndpoint: envEndpoint, EnvToken: "env-token"},
			want: Config{Endpoint: envEndpoint, Token: "env-token"},
		},
		{
			name:         "flag beats env and file",
			file:         &Config{Endpoint: fileEndpoint, Token: "file-token"},
			env:          map[string]string{EnvEndpoint: envEndpoint, EnvToken: "env-token"},
			flagEndpoint: flagEndpoint,
			flagToken:    "flag-token",
			want:         Config{Endpoint: flagEndpoint, Token: "flag-token"},
		},
		{
			name:      "each value is resolved on its own",
			file:      &Config{Endpoint: fileEndpoint, Token: "file-token"},
			env:       map[string]string{EnvEndpoint: envEndpoint},
			flagToken: "flag-token",
			want:      Config{Endpoint: envEndpoint, Token: "flag-token"},
		},
		{
			name: "empty env counts as unset",
			file: &Config{Endpoint: fileEndpoint, Token: "file-token"},
			env:  map[string]string{EnvEndpoint: "", EnvToken: "  "},
			want: Config{Endpoint: fileEndpoint, Token: "file-token"},
		},
		{
			name: "endpoint is normalized",
			env:  map[string]string{EnvEndpoint: "https://env.example.com/base//", EnvToken: "env-token"},
			want: Config{Endpoint: "https://env.example.com/base", Token: "env-token"},
		},
		{
			name: "nothing configured",
			want: Config{},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			dir := t.TempDir()
			env := map[string]string{"XDG_CONFIG_HOME": dir}
			for k, v := range tt.env {
				env[k] = v
			}
			if tt.file != nil {
				if err := Save(filepath.Join(dir, "chimein", "config.json"), *tt.file); err != nil {
					t.Fatal(err)
				}
			}
			got, err := source(env, "").Resolve(tt.flagEndpoint, tt.flagToken, true)
			if err != nil {
				t.Fatal(err)
			}
			if got != tt.want {
				t.Errorf("Resolve() = %+v, want %+v", got, tt.want)
			}
		})
	}
}

func TestResolveBrokenFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "chimein", "config.json")
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("{not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	env := map[string]string{"XDG_CONFIG_HOME": dir, EnvEndpoint: "https://env.example.com"}

	// The file is not needed when the token is not, so it must not be read.
	cfg, err := source(env, "").Resolve("", "", false)
	if err != nil {
		t.Fatalf("Resolve without token: %v", err)
	}
	if cfg.Endpoint != "https://env.example.com" {
		t.Errorf("endpoint = %q", cfg.Endpoint)
	}
	if _, err := source(env, "").Resolve("", "", true); err == nil {
		t.Error("Resolve needing the token from a malformed file: want error")
	}
}

func TestNormalizeEndpoint(t *testing.T) {
	tests := []struct {
		in      string
		want    string
		wantErr bool
	}{
		{"https://comments.example.com", "https://comments.example.com", false},
		{"https://comments.example.com/", "https://comments.example.com", false},
		{"  http://localhost:8787///  ", "http://localhost:8787", false},
		{"https://example.com/comments/", "https://example.com/comments", false},
		{"comments.example.com", "", true},
		{"ftp://comments.example.com", "", true},
		{"https://", "", true},
		{"https://example.com/?a=1", "", true},
		{"https://example.com/#frag", "", true},
		{"", "", true},
		{"   ", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.in, func(t *testing.T) {
			got, err := NormalizeEndpoint(tt.in)
			if (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("NormalizeEndpoint(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}
