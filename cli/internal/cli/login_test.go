package cli

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/BlackHole1/chimein/cli/internal/config"
)

func readConfig(t *testing.T, dir string) (config.Config, bool) {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, "chimein", "config.json"))
	if os.IsNotExist(err) {
		return config.Config{}, false
	}
	if err != nil {
		t.Fatal(err)
	}
	var cfg config.Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		t.Fatalf("config file is not JSON: %v\n%s", err, data)
	}
	return cfg, true
}

func TestLogin(t *testing.T) {
	tests := []struct {
		name       string
		args       func(url string) []string
		env        map[string]string
		stdin      string
		wantCode   int
		wantSaved  string // token expected in the config file, "" for no file
		wantStdout []string
		wantStderr []string
		wantStats  bool
		wantPrompt bool
	}{
		{
			name:       "token flag",
			args:       func(url string) []string { return []string{"login", "--endpoint", url + "/", "--token", adminToken} },
			wantSaved:  adminToken,
			wantStdout: []string{"Saved configuration to ", "Logged in to http://127.0.0.1", "(2 pending, 1 approved, 1 rejected)"},
			wantStats:  true,
		},
		{
			name:       "token from stdin",
			args:       func(url string) []string { return []string{"login", "--endpoint", url} },
			stdin:      "  " + adminToken + "  \nignored second line\n",
			wantSaved:  adminToken,
			wantStdout: []string{"Logged in to "},
			wantStats:  true,
			wantPrompt: true,
		},
		{
			name:       "token from stdin without newline",
			args:       func(url string) []string { return []string{"login", "--endpoint=" + url} },
			stdin:      adminToken,
			wantSaved:  adminToken,
			wantStats:  true,
			wantPrompt: true,
		},
		{
			name:       "stdin is used even when CHIMEIN_TOKEN is set",
			args:       func(url string) []string { return []string{"login", "--endpoint", url} },
			env:        map[string]string{"CHIMEIN_TOKEN": "env-token"},
			stdin:      adminToken + "\n",
			wantSaved:  adminToken,
			wantStats:  true,
			wantPrompt: true,
		},
		{
			name:       "rejected token is reported",
			args:       func(url string) []string { return []string{"login", "--endpoint", url, "--token", "wrong-token"} },
			wantCode:   1,
			wantSaved:  "wrong-token",
			wantStderr: []string{"the configuration was saved, but verifying it against", "Invalid admin token (unauthorized)"},
			wantStats:  true,
		},
		{
			name:       "no token given",
			args:       func(url string) []string { return []string{"login", "--endpoint", url} },
			stdin:      "\n",
			wantCode:   1,
			wantStderr: []string{"no token provided"},
			wantPrompt: true,
		},
		{
			name:       "endpoint is required",
			args:       func(url string) []string { return []string{"login", "--token", adminToken} },
			wantCode:   2,
			wantStderr: []string{"login requires --endpoint", "chimein login --endpoint URL [--token TOKEN]"},
		},
		{
			name: "endpoint needs a scheme",
			args: func(url string) []string {
				return []string{"login", "--endpoint", "comments.example.com", "--token", adminToken}
			},
			wantCode:   2,
			wantStderr: []string{"must start with http:// or https://"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, seed())
			dir := t.TempDir()
			env := map[string]string{"XDG_CONFIG_HOME": dir}
			for k, v := range tt.env {
				env[k] = v
			}
			res := runApp(t, env, tt.stdin, tt.args(f.srv.URL)...)
			if res.code != tt.wantCode {
				t.Errorf("exit code = %d, want %d\nstderr: %s", res.code, tt.wantCode, res.stderr)
			}
			assertContains(t, "stdout", res.stdout, tt.wantStdout...)
			assertContains(t, "stderr", res.stderr, tt.wantStderr...)
			if got := strings.Contains(res.stderr, "Admin token: "); got != tt.wantPrompt {
				t.Errorf("prompt on stderr = %v, want %v", got, tt.wantPrompt)
			}
			if strings.Contains(res.stdout, "Admin token") {
				t.Errorf("the prompt must not go to stdout: %s", res.stdout)
			}
			if strings.Contains(res.stdout+res.stderr, "wrong-token") {
				t.Errorf("token printed:\n%s\n%s", res.stdout, res.stderr)
			}

			if tt.wantStats {
				assertRequests(t, f, "GET /admin/stats")
			} else {
				assertRequests(t, f)
			}

			cfg, ok := readConfig(t, dir)
			if ok != (tt.wantSaved != "") {
				t.Fatalf("config file exists = %v, want %v", ok, tt.wantSaved != "")
			}
			if !ok {
				return
			}
			if cfg.Endpoint != f.srv.URL || cfg.Token != tt.wantSaved {
				t.Errorf("saved config has endpoint %q (want %q) and an unexpected token = %v",
					cfg.Endpoint, f.srv.URL, cfg.Token != tt.wantSaved)
			}
			if runtime.GOOS != "windows" {
				info, err := os.Stat(filepath.Join(dir, "chimein", "config.json"))
				if err != nil {
					t.Fatal(err)
				}
				if info.Mode().Perm() != 0o600 {
					t.Errorf("config file mode = %o, want 600", info.Mode().Perm())
				}
				info, err = os.Stat(filepath.Join(dir, "chimein"))
				if err != nil {
					t.Fatal(err)
				}
				if info.Mode().Perm() != 0o700 {
					t.Errorf("config directory mode = %o, want 700", info.Mode().Perm())
				}
			}
		})
	}
}

func TestLoginThenUse(t *testing.T) {
	f := newFake(t, seed())
	env := map[string]string{"XDG_CONFIG_HOME": t.TempDir()}
	if res := runApp(t, env, adminToken+"\n", "login", "--endpoint", f.srv.URL); res.code != 0 {
		t.Fatalf("login failed: %s", res.stderr)
	}
	res := runApp(t, env, "", "stats")
	if res.code != 0 {
		t.Fatalf("stats with the saved config failed: %s", res.stderr)
	}
	assertContains(t, "stdout", res.stdout, "pending:  2")
}

// TestPrecedence runs real commands against three servers to see which
// endpoint and which token win.
func TestPrecedence(t *testing.T) {
	fileSrv, envSrv, flagSrv := newFake(t, seed()), newFake(t, seed()), newFake(t, seed())
	servers := map[string]*fake{"file": fileSrv, "env": envSrv, "flag": flagSrv}

	tests := []struct {
		name      string
		env       bool
		args      func() []string
		wantSrv   string
		wantToken string
	}{
		{
			name:    "config file alone",
			args:    func() []string { return []string{"stats"} },
			wantSrv: "file", wantToken: "file-token",
		},
		{
			name:    "environment beats the file",
			env:     true,
			args:    func() []string { return []string{"stats"} },
			wantSrv: "env", wantToken: "env-token",
		},
		{
			name: "flags beat the environment",
			env:  true,
			args: func() []string {
				return []string{"stats", "--endpoint", flagSrv.srv.URL, "--token", "flag-token"}
			},
			wantSrv: "flag", wantToken: "flag-token",
		},
		{
			name: "flags before the command name",
			env:  true,
			args: func() []string {
				return []string{"--endpoint", flagSrv.srv.URL, "--token=flag-token", "stats"}
			},
			wantSrv: "flag", wantToken: "flag-token",
		},
		{
			name:    "values mix across sources",
			env:     true,
			args:    func() []string { return []string{"stats", "--token", "flag-token"} },
			wantSrv: "env", wantToken: "flag-token",
		},
		{
			name:    "endpoint flag with the file token",
			args:    func() []string { return []string{"stats", "--endpoint", flagSrv.srv.URL} },
			wantSrv: "flag", wantToken: "file-token",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for _, s := range servers {
				s.mu.Lock()
				s.requests = nil
				s.mu.Unlock()
			}
			dir := t.TempDir()
			err := config.Save(filepath.Join(dir, "chimein", "config.json"), config.Config{Endpoint: fileSrv.srv.URL, Token: "file-token"})
			if err != nil {
				t.Fatal(err)
			}
			env := map[string]string{"XDG_CONFIG_HOME": dir}
			if tt.env {
				env["CHIMEIN_ENDPOINT"] = envSrv.srv.URL
				env["CHIMEIN_TOKEN"] = "env-token"
			}
			// None of these tokens is valid, so the reply is a 401; what
			// matters is where the request went and what it carried.
			runApp(t, env, "", tt.args()...)
			for name, s := range servers {
				got := s.recorded()
				if name != tt.wantSrv {
					if len(got) != 0 {
						t.Errorf("the %s server got %d requests, want none", name, len(got))
					}
					continue
				}
				if len(got) != 1 || got[0].Auth != "Bearer "+tt.wantToken {
					t.Errorf("the %s server got %+v, want one request with token %q", name, got, tt.wantToken)
				}
			}
		})
	}
}
