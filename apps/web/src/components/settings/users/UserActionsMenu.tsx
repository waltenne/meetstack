import { useTranslation } from "react-i18next";
import { Edit3, KeyRound, LockKeyhole, UserCheck, UserX } from "lucide-react";
import type { AdminUserRow } from "./types.js";

interface UserActionsMenuProps {
  user: AdminUserRow;
  isSelf: boolean;
  className: string;
  disabledItemClassName?: string;
  onClose: () => void;
  onEdit: (user: AdminUserRow) => void;
  onResetPassword: (user: AdminUserRow) => void;
  onToggleStatus: (user: AdminUserRow) => void;
  onRevokeSessions: (user: AdminUserRow) => void;
}

export function UserActionsMenu({
  user,
  isSelf,
  className,
  disabledItemClassName = "disabled:cursor-not-allowed disabled:opacity-50",
  onClose,
  onEdit,
  onResetPassword,
  onToggleStatus,
  onRevokeSessions,
}: UserActionsMenuProps) {
  const { t } = useTranslation(["settings", "common"]);

  return (
    <div role="menu" className={className}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onEdit(user);
        }}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
      >
        <Edit3 className="h-3.5 w-3.5" /> {t("common:edit", "Editar")}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onResetPassword(user);
        }}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
      >
        <KeyRound className="h-3.5 w-3.5" />{" "}
        {t("settings:users.resetPassword", "Redefinir senha")}
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={isSelf}
        onClick={() => {
          onClose();
          onToggleStatus(user);
        }}
        className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent ${disabledItemClassName}`}
      >
        {user.status === "active" ? (
          <UserX className="h-3.5 w-3.5" />
        ) : (
          <UserCheck className="h-3.5 w-3.5" />
        )}
        {user.status === "active"
          ? t("settings:users.disable", "Desativar")
          : t("settings:users.activate", "Ativar")}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onRevokeSessions(user);
        }}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
      >
        <LockKeyhole className="h-3.5 w-3.5" />{" "}
        {t("settings:users.revokeSessions", "Revogar sessões")}
      </button>
    </div>
  );
}
