import { createContext, useContext } from "react";

export type QuickSettingsModalId =
  | "profile"
  | "password"
  | "language"
  | "appearance"
  | "accent"
  | "interface";

export interface UserQuickSettingsContextValue {
  activeModal: QuickSettingsModalId | null;
  openModal: (id: QuickSettingsModalId, triggerEl?: HTMLElement | null) => void;
  closeModal: () => void;
  showToast: (message: string, tone?: "success" | "error") => void;
}

export const UserQuickSettingsContext =
  createContext<UserQuickSettingsContextValue | null>(null);

export function useUserQuickSettings(): UserQuickSettingsContextValue {
  const ctx = useContext(UserQuickSettingsContext);
  if (!ctx) {
    throw new Error(
      "useUserQuickSettings must be used within UserQuickSettingsProvider",
    );
  }
  return ctx;
}
