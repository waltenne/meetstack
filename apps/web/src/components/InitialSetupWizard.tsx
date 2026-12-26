import { useState, type FormEvent } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input, MeetStackLogo, setStudioCsrf } from "@meetstack/ui";
import { useTheme } from "../context/ThemeContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { LanguageSelector } from "./LanguageSelector.js";

interface InitialSetupWizardProps {
  requiresToken: boolean;
  onCompleted: () => void;
}

export function InitialSetupWizard({
  requiresToken,
  onCompleted,
}: InitialSetupWizardProps) {
  const { i18n } = useTranslation(["common"]);
  const { resolvedTheme } = useTheme();
  const { updatePreferences } = useUserPreferences();
  const isPt = (i18n.resolvedLanguage ?? i18n.language ?? "pt-BR")
    .toLowerCase()
    .startsWith("pt");

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [bootstrapToken, setBootstrapToken] = useState("");
  const [showTokenField, setShowTokenField] = useState(requiresToken);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTheme = () =>
    updatePreferences({ theme: resolvedTheme === "dark" ? "light" : "dark" });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError(
        isPt
          ? "Informe um nome com pelo menos 2 caracteres."
          : "Please enter a name with at least 2 characters.",
      );
      return;
    }

    if (password.length < 12) {
      setError(
        isPt
          ? "A senha deve ter no mínimo 12 caracteres."
          : "Password must be at least 12 characters.",
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(isPt ? "As senhas não coincidem." : "Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, string> = {
        name: name.trim(),
        email: email.trim(),
        password,
      };
      if (username.trim()) {
        payload.username = username.trim().toLowerCase();
      }
      if (bootstrapToken.trim()) {
        payload.bootstrapToken = bootstrapToken.trim();
      }

      const res = await fetch("/api/auth/bootstrap", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        csrfToken?: string;
      };

      if (!res.ok) {
        if (res.status === 403 && !showTokenField) {
          setShowTokenField(true);
        }
        setError(
          data.error ||
            (isPt
              ? "Não foi possível criar o administrador inicial."
              : "Could not create the initial administrator."),
        );
        setSubmitting(false);
        return;
      }

      if (typeof data.csrfToken === "string") {
        setStudioCsrf(data.csrfToken);
      }

      onCompleted();
    } catch {
      setError(
        isPt
          ? "Erro de conexão com a API. Tente novamente."
          : "API connection error. Please try again.",
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="initial-setup-wizard"
      className="min-h-[100dvh] w-full bg-background text-foreground flex flex-col"
    >
      <header className="h-14 px-4 sm:px-6 border-b border-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MeetStackLogo size="sm" variant="compact" />
          <span className="font-semibold tracking-tight text-sm text-foreground">
            MeetStack
          </span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={isPt ? "Alternar tema" : "Toggle theme"}
            className="h-auto w-auto p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-slate-700" />
            )}
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-2 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {isPt
                ? "Configuração inicial do MeetStack"
                : "MeetStack Initial Setup"}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {isPt
                ? "Crie a primeira conta de administrador para iniciar sua instância."
                : "Create the first administrator account to initialize your instance."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="setup-error"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs sm:text-sm text-destructive"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="setup-name"
                className="block text-xs font-medium text-foreground"
              >
                {isPt ? "Nome completo" : "Full name"}
              </label>
              <Input
                id="setup-name"
                data-testid="setup-name-input"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setName(nextName);
                  if (!usernameEdited) {
                    const suggested = nextName
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                      .toLowerCase()
                      .replace(/[^a-z0-9._-]+/g, ".")
                      .replace(/^[._-]+|[._-]+$/g, "")
                      .slice(0, 32);
                    setUsername(suggested);
                  }
                }}
                placeholder={isPt ? "Ex.: Maria Silva" : "e.g. Alex Rivera"}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setup-username"
                className="block text-xs font-medium text-foreground"
              >
                {isPt ? "Usuário (username)" : "Username"}
              </label>
              <Input
                id="setup-username"
                data-testid="setup-username-input"
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => {
                  setUsernameEdited(true);
                  setUsername(e.target.value.toLowerCase().replace(/\s+/g, ""));
                }}
                placeholder="ex: admin.meetstack"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setup-email"
                className="block text-xs font-medium text-foreground"
              >
                {isPt ? "E-mail do administrador" : "Administrator email"}
              </label>
              <Input
                id="setup-email"
                data-testid="setup-email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@meetstack.local"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setup-password"
                className="block text-xs font-medium text-foreground"
              >
                {isPt ? "Senha" : "Password"}
              </label>
              <div className="relative">
                <Input
                  id="setup-password"
                  data-testid="setup-password-input"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? isPt
                        ? "Ocultar senha"
                        : "Hide password"
                      : isPt
                        ? "Mostrar senha"
                        : "Show password"
                  }
                  className="absolute right-2.5 top-1/2 h-auto w-auto -translate-y-1/2 rounded-none p-0 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-offset-0"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {isPt
                  ? "Mínimo de 12 caracteres."
                  : "Minimum of 12 characters."}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setup-confirm-password"
                className="block text-xs font-medium text-foreground"
              >
                {isPt ? "Confirmar senha" : "Confirm password"}
              </label>
              <Input
                id="setup-confirm-password"
                data-testid="setup-confirm-password-input"
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {showTokenField && (
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-token"
                  className="flex items-center gap-1.5 text-xs font-medium text-foreground"
                >
                  <KeyRound className="w-3.5 h-3.5 text-primary" />
                  <span>
                    {isPt
                      ? "Token de bootstrap (MEETSTACK_BOOTSTRAP_TOKEN)"
                      : "Bootstrap token (MEETSTACK_BOOTSTRAP_TOKEN)"}
                  </span>
                </label>
                <Input
                  id="setup-token"
                  data-testid="setup-token-input"
                  type="password"
                  required={requiresToken}
                  value={bootstrapToken}
                  onChange={(e) => setBootstrapToken(e.target.value)}
                  placeholder={
                    isPt
                      ? "Cole o token configurado no servidor"
                      : "Paste the server bootstrap token"
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting}
              data-testid="setup-submit-button"
              className="w-full gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {submitting
                  ? isPt
                    ? "Criando administrador..."
                    : "Creating administrator..."
                  : isPt
                    ? "Criar administrador e continuar"
                    : "Create administrator and continue"}
              </span>
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
