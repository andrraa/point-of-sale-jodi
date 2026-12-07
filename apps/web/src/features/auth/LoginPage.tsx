import { LogIn, Moon, Store, Sun } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button, Card, TextField } from "../../components/m3/index.js";
import { ApiError, apiFetch } from "../../lib/api.js";
import { useAuth, type AuthUser, type StoreInfo } from "../../lib/auth.js";
import { useTheme } from "../../lib/theme.js";

interface LoginResponse {
  user: AuthUser;
  store: StoreInfo | null;
}

export function LoginPage() {
  const { setSessionData } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const data = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { username: username.trim(), password },
      });
      setSessionData(data);
      navigate(data.user.role === "cashier" ? "/cashier" : "/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
        className="fixed top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
      >
        {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>

      <Card variant="elevated" className="w-full max-w-sm p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container mb-4">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-medium text-on-surface">Masuk ke Point of Sale</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Gunakan username dan password akun kasir atau admin.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label="Username"
            name="username"
            autoComplete="username"
            autoFocus
            required
            placeholder="Contoh: admin"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="Masukkan password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error ? (
            <div
              role="alert"
              className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs font-medium text-on-error-container"
            >
              {error}
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            icon={<LogIn className="h-4 w-4" />}
            className="w-full mt-2"
          >
            Masuk
          </Button>
        </form>
      </Card>
    </div>
  );
}
