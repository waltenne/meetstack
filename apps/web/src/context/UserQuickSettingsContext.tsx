import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Toast } from "@meetstack/ui";
import { UserProfileDialog } from "../components/quick-settings/UserProfileDialog.js";
import { ChangePasswordDialog } from "../components/quick-settings/ChangePasswordDialog.js";
import { LanguagePreferencesDialog } from "../components/quick-settings/LanguagePreferencesDialog.js";
import { ThemeStudioDialog } from "../components/theme-studio/ThemeStudioDialog.js";

export type QuickSettingsModalId =
  "profile" | "password" | "language" | "appearance" | "accent" | "interface";

interface ToastState {
  id: number;
  message: string;
  tone: "success" | "error";
}

interface UserQuickSettingsContextValue {
  activeModal: QuickSettingsModalId | null;
  openModal: (id: QuickSettingsModalId, triggerEl?: HTMLElement | null) => void;
  closeModal: () => void;
  showToast: (message: string, tone?: "success" | "error") => void;
}

const UserQuickSettingsContext =
  createContext<UserQuickSettingsContextValue | null>(null);

export function UserQuickSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeModal, setActiveModal] = useState<QuickSettingsModalId | null>(
    null,
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const openModal = useCallback(
    (id: QuickSettingsModalId, triggerEl?: HTMLElement | null) => {
      if (triggerEl) {
        triggerRef.current = triggerEl;
      }
      setActiveModal(id);
    },
    [],
  );

  const closeModal = useCallback(() => {
    setActiveModal(null);
    const el = triggerRef.current;
    if (el && typeof el.focus === "function") {
      requestAnimationFrame(() => {
        el.focus();
      });
    }
  }, []);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" = "success") => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const nextId = Date.now();
      setToast({ id: nextId, message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === nextId ? null : current));
      }, 3600);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const value = useMemo(
    () => ({
      activeModal,
      openModal,
      closeModal,
      showToast,
    }),
    [activeModal, openModal, closeModal, showToast],
  );

  return (
    <UserQuickSettingsContext.Provider value={value}>
      {children}
      <UserProfileDialog
        open={activeModal === "profile"}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      />
      <ChangePasswordDialog
        open={activeModal === "password"}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      />
      <LanguagePreferencesDialog
        open={activeModal === "language"}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      />
      <ThemeStudioDialog
        open={
          activeModal === "appearance" ||
          activeModal === "accent" ||
          activeModal === "interface"
        }
        initialTab={
          activeModal === "accent"
            ? "colors"
            : activeModal === "interface"
              ? "interface"
              : "themes"
        }
        legacyTestId={
          activeModal === "accent"
            ? "quick-accent-dialog"
            : activeModal === "interface"
              ? "quick-interface-dialog"
              : "quick-appearance-dialog"
        }
        onSaved={(message) => showToast(message)}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      />
      {toast && (
        <div className="fixed bottom-4 right-4 z-[80] w-full max-w-sm">
          <Toast
            data-testid="quick-settings-toast"
            variant={toast.tone === "success" ? "success" : "error"}
            description={toast.message}
            onDismiss={() => setToast(null)}
          />
        </div>
      )}
    </UserQuickSettingsContext.Provider>
  );
}

export function useUserQuickSettings(): UserQuickSettingsContextValue {
  const ctx = useContext(UserQuickSettingsContext);
  if (!ctx) {
    throw new Error(
      "useUserQuickSettings must be used within UserQuickSettingsProvider",
    );
  }
  return ctx;
}
