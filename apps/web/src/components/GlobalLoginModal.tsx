import { useState, useEffect, useCallback } from "react";
import { cn, Button, Input } from "@meetstack/ui";
import { Eye, EyeOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@radix-ui/react-dialog";

interface GlobalLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  t: (key: string, options?: string | undefined) => string;
}

export function GlobalLoginModal({
  isOpen,
  onClose,
  onLogin,
  t,
}: GlobalLoginModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Handle login submission

  // Handle password visibility toggle
  const togglePasswordVisibility = useCallback(() => {
    setShowPassword(!showPassword);
  }, [showPassword]);

  // Handle login submission
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setError(null);

      try {
        await onLogin(email, password);
        setSubmitting(false);
        onClose();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t("modal:loginError", "Credenciais inválidas"),
        );
        setSubmitting(false);
      }
    },
    [email, onLogin, onClose, password, t],
  );

  // Handle Escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Prevent focus trapping issues by returning focus to triggering element on close
  useEffect(() => {
    return () => {
      // Focus will be managed by the caller
    };
  }, []);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="max-w-sm sm:max-w-md md:max-w-lg bg-card border-border rounded-lg p-6 shadow-lg"
        dir={t("layout:rtl", "ltr") === "rtl" ? "rtl" : "ltr"}
      >
        <DialogTitle className="text-lg font-bold text-foreground flex flex-col items-start gap-2">
          {t("modal:title", "Entre ao MeetStack")}
        </DialogTitle>

        <DialogDescription className="text-muted-foreground">
          {t("modal:description", "Faça login para acessar esta ferramenta.")}
        </DialogDescription>

        {/* Error display */}
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
          aria-labelledby="modal-title-1"
        >
          <Input
            type="text"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("modal:identifierPlaceholder", "Usuário ou e-mail")}
            className={cn(
              "rounded-lg border-border text-foreground",
              "placeholder:text-muted-foreground",
            )}
            aria-label={t("modal:identifierLabel", "Usuário ou e-mail")}
            autoComplete="username"
            required
          />

          <Input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("modal:passwordPlaceholder", "Senha")}
            className={cn(
              "rounded-lg border-border text-foreground",
              "placeholder:text-muted-foreground",
            )}
            aria-label={t("modal:passwordLabel", "Senha")}
            autoComplete="current-password"
            required
          />

          <div className="flex items-center justify-between">
            <Button
              variant="secondary"
              onClick={togglePasswordVisibility}
              disabled={submitting}
              className="ml-2 py-2 px-3 rounded-lg text-sm transition-colors"
            >
              {showPassword
                ? t("modal:hidePassword", "Ocultar")
                : t("modal:showPassword", "Mostrar")}
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <EyeOff className="w-3.5 h-3.5 shrink-0 hidden" />
            </Button>
          </div>

          {/* Password strength / recovery info */}
          <div className="text-xs text-muted-foreground">
            {t(
              "modal:autoComplete",
              "Suporte a gerenciadores de senhas e autocomplete.",
            )}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting
              ? t("modal:loggingIn", "Entrando...")
              : t("modal:loginButton", "Entrar")}
          </Button>
        </form>

        {/* Password recovery link */}
        {t("modal:hasAccount", "Não tem uma conta?") !== undefined && (
          <p className="mt-3 text-xs text-muted-foreground">
            {t("modal:noAccount", "Não tem uma conta?")}
            <a
              href="/auth/register"
              className="text-primary hover:text-primary/90 underline"
            >
              {t("modal:register", "Registre-se")}
            </a>
          </p>
        )}

        <div className="mt-4 pt-4 border-t border-border flex flex-col sm:flex-row gap-2 justify-end">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={submitting}
            className="flex-1"
          >
            {t("modal:cancel", "Cancelar")}
          </Button>

          {/* Recovery form toggle */}
          {t("modal:forgotPassword", "Esqueceu a senha?") !== undefined && (
            <>
              <Button
                variant="link"
                onClick={() =>
                  alert(
                    t(
                      "modal:featureNotImplemented",
                      "Recuperação de senha em desenvolvimento",
                    ),
                  )
                }
                className="text-sm text-primary hover:text-primary/90"
              >
                {t("modal:forgotPassword", "Recuperar senha")}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
