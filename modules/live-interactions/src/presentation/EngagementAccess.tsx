import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { Button, ErrorState, Input, LoadingState } from "@meetstack/ui";
import type { PermissionKey } from "@meetstack/contracts";
import {
  EngagementError,
  reqJson,
  setEngagementCsrf,
} from "./engagement-http.js";

const Permissions = createContext<PermissionKey[]>([]);
export function useEngagementPermissions() {
  const permissions = useContext(Permissions);
  return (key: PermissionKey) => permissions.includes(key);
}

type Status =
  "loading" | "guest" | "login" | "change" | "denied" | "unavailable" | "ready";
function statusFor(error: unknown): Status {
  if (error instanceof EngagementError) {
    if (error.code === "PASSWORD_CHANGE_REQUIRED") return "change";
    if (error.status === 401) return "login";
    if (error.status === 403) return "denied";
  }
  return "unavailable";
}

export function EngagementAccess({
  permission,
  guest,
  workspaceId,
  onAuthenticated,
  loginGate,
  children,
}: {
  permission: PermissionKey;
  guest?: (login: () => void) => ReactNode;
  workspaceId?: string;
  onAuthenticated?: () => Promise<void>;
  loginGate?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const [status, setStatus] = useState<Status>("loading");
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let generation = 0;
    let userId: string | undefined;
    async function check() {
      const current = ++generation;
      try {
        const me = await reqJson<{
          user: { id: string; mustChangePassword: boolean };
          csrfToken: string;
        }>("/api/auth/me");
        if (current !== generation) return;
        setEngagementCsrf(me.csrfToken);
        if (me.user.mustChangePassword) {
          setStatus("change");
          return;
        }
        if (userId && userId !== me.user.id) setStatus("loading");
        userId = me.user.id;
        const effective = await reqJson<{ permissions: PermissionKey[] }>(
          `/api/auth/me/permissions?workspaceId=${encodeURIComponent(workspaceId ?? "default")}`,
        );
        if (current !== generation) return;
        setPermissions(effective.permissions);
        setStatus(
          effective.permissions.includes(permission) ? "ready" : "denied",
        );
      } catch (error) {
        if (current !== generation) return;
        setEngagementCsrf();
        setPermissions([]);
        const next = statusFor(error);
        setStatus(guest && next === "login" ? "guest" : next);
      }
    }
    const onFailure = (event: Event) => {
      generation++;
      const error = (event as CustomEvent<EngagementError>).detail;
      if (
        error.code === "CSRF_TOKEN_INVALID" ||
        error.code === "PASSWORD_CHANGE_REQUIRED"
      ) {
        void check();
        return;
      }
      setStatus(statusFor(error));
    };
    const refresh = () => {
      if (!document.hidden) void check();
    };
    void check();
    window.addEventListener("engagement-access-error", onFailure);
    window.addEventListener("focus", refresh);
    window.addEventListener("studio-session-check", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("meetstack:auth-session-changed", refresh);
    const interval = window.setInterval(refresh, 60000);
    return () => {
      generation++;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("studio-session-check", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("meetstack:auth-session-changed", refresh);
      window.removeEventListener("engagement-access-error", onFailure);
      setEngagementCsrf();
    };
  }, [attempt, permission, workspaceId, guest]);
  function retry() {
    setFailed(false);
    setStatus("loading");
    setAttempt((n) => n + 1);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setFailed(false);
    try {
      await reqJson(
        status === "change" ? "/api/auth/change-password" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(data)),
        },
      );
      await onAuthenticated?.();
      retry();
    } catch (error) {
      if (error instanceof EngagementError && error.status < 500) {
        if (status === "change" && error.status === 401) retry();
        else setFailed(true);
      } else setStatus("unavailable");
    } finally {
      setBusy(false);
    }
  }
  if (status === "guest" && guest)
    return <>{guest(() => setStatus("login"))}</>;
  if (status === "ready")
    return (
      <Permissions.Provider value={permissions}>
        {children}
      </Permissions.Provider>
    );
  if ((status === "guest" || status === "login") && loginGate) {
    return <>{loginGate}</>;
  }
  const changing = status === "change";
  const form = changing || status === "login";
  if (status === "loading") {
    return (
      <section className="mx-auto max-w-sm p-6 text-foreground">
        <LoadingState label={t("engagement.loading")} rows={3} />
      </section>
    );
  }
  if (status === "denied" || status === "unavailable") {
    return (
      <section className="mx-auto max-w-sm p-6 text-foreground">
        <ErrorState
          title={t(`engagement.${status}`)}
          action={
            <Button type="button" onClick={retry}>
              {t("retry")}
            </Button>
          }
        />
      </section>
    );
  }
  return (
    <section className="mx-auto max-w-sm space-y-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm">
      <p role="status" className="text-sm font-medium text-foreground">
        {t(`engagement.${status}`)}
      </p>
      {form ? (
        <form className="grid gap-3 text-sm" onSubmit={submit}>
          {!changing && (
            <label className="grid gap-1.5 font-medium">
              {t("engagement.email")}
              <Input
                type="email"
                name="email"
                autoComplete="username"
                error={failed}
                required
              />
            </label>
          )}
          <label className="grid gap-1.5 font-medium">
            {t("engagement.password")}
            <Input
              type="password"
              autoComplete="current-password"
              name={changing ? "currentPassword" : "password"}
              error={failed}
              required
            />
          </label>
          {changing && (
            <label className="grid gap-1.5 font-medium">
              {t("engagement.newPassword")}
              <Input
                type="password"
                autoComplete="new-password"
                name="newPassword"
                error={failed}
                required
              />
            </label>
          )}
          {failed && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {t(
                changing ? "engagement.changeFailed" : "engagement.loginFailed",
              )}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {t(changing ? "engagement.update" : "engagement.enter")}
          </Button>
        </form>
      ) : (
        <Button type="button" onClick={retry}>
          {t("retry")}
        </Button>
      )}
    </section>
  );
}
