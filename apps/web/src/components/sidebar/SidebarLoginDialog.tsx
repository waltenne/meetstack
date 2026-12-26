import React from "react";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { Button, Input, MeetStackLogo } from "@meetstack/ui";

export interface SidebarLoginDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  id: string;
  tr: (key: string, ptFallback: string, enFallback: string) => string;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  busy: boolean;
  authError: string | null;
  mutationRef: React.MutableRefObject<boolean>;
  closeLogin: () => void;
  submitLogin: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
}

export function SidebarLoginDialog({
  dialogRef,
  id,
  tr,
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  busy,
  authError,
  mutationRef,
  closeLogin,
  submitLogin,
}: SidebarLoginDialogProps) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-login-title`}
      aria-describedby={`${id}-login-description`}
      onCancel={(event) => {
        event.preventDefault();
        closeLogin();
      }}
      onClose={() => {
        if (!mutationRef.current) closeLogin();
      }}
      className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/60"
    >
      <form
        onSubmit={(event) => void submitLogin(event)}
        className="space-y-5 p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <MeetStackLogo
              size="md"
              variant="compact"
              subtitle={tr(
                "brandSubtitle",
                "EVENT OPERATING SYSTEM",
                "EVENT OPERATING SYSTEM",
              )}
            />
            <h2
              id={`${id}-login-title`}
              className="text-xl font-semibold tracking-tight"
            >
              {tr("loginTitle", "Entrar no MeetStack", "Sign in to MeetStack")}
            </h2>
            <p
              id={`${id}-login-description`}
              className="text-sm text-muted-foreground"
            >
              {tr(
                "loginDescription",
                "Utilize suas credenciais para acessar sua conta.",
                "Use your credentials to access your account.",
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={closeLogin}
            disabled={busy}
            aria-label={tr("closeLogin", "Fechar login", "Close sign-in")}
            className="h-8 w-8 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-email`} className="text-sm font-medium">
            {tr("identifier", "Usuário ou e-mail", "Username or email")}
          </label>
          <Input
            id={`${id}-email`}
            name="identifier"
            type="text"
            autoComplete="username"
            required
            value={email}
            disabled={busy}
            onChange={(event) => setEmail(event.target.value)}
            className="disabled:opacity-60"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-password`} className="text-sm font-medium">
            {tr("password", "Senha", "Password")}
          </label>
          <div className="relative">
            <Input
              id={`${id}-password`}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              disabled={busy}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-11 disabled:opacity-60"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={
                showPassword
                  ? tr("hidePassword", "Ocultar senha", "Hide password")
                  : tr("showPassword", "Mostrar senha", "Show password")
              }
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex h-full w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
        {authError && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {authError}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy || !email.trim() || !password}
          className="h-10 w-full gap-2 text-sm font-semibold"
        >
          {busy && (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          )}
          {busy
            ? tr("signingIn", "Entrando...", "Signing in...")
            : tr("loginSubmit", "Entrar", "Sign in")}
        </Button>
      </form>
    </dialog>
  );
}
