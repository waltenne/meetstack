import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  StatusBadge,
  ConfirmDialog,
  cn,
} from "@meetstack/ui";
import type { ActivityStatus } from "../domain/crm-models.js";

export function ChoiceButton({
  active,
  children,
  onClick,
  className,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-auto px-3 py-2 rounded-xl gap-1.5 text-xs font-semibold whitespace-nowrap",
        active
          ? "bg-primary/15 text-primary border-primary/30"
          : "bg-card text-muted-foreground",
        className,
      )}
    >
      {children}
    </Button>
  );
}

const labels = {
  pending: "Pendente",
  completed: "Concluída",
  canceled: "Cancelada",
  logged: "Registrada",
} satisfies Record<ActivityStatus, string>;
export function ActivityBadge({ status }: { status: ActivityStatus }) {
  return (
    <StatusBadge
      showDot={false}
      status={
        status === "pending"
          ? "degraded"
          : status === "canceled"
            ? "offline"
            : "online"
      }
      label={labels[status]}
    />
  );
}

export function CrmDialog({
  children,
  onClose,
  drawer = false,
  wide = false,
}: {
  children: ReactNode;
  onClose: () => void;
  drawer?: boolean;
  wide?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          "overflow-y-auto p-5",
          wide ? "max-w-lg" : "max-w-md",
          drawer
            ? "left-auto right-0 top-0 h-dvh translate-x-0 translate-y-0 block space-y-4 sm:rounded-none"
            : "max-h-[90dvh] w-[calc(100%-2rem)]",
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function DialogActions({
  onCancel,
  onConfirm,
  label,
}: {
  onCancel: () => void;
  onConfirm: () => Promise<void>;
  label: string;
}) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" size="sm" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="button" size="sm" onClick={onConfirm}>
        {label}
      </Button>
    </DialogFooter>
  );
}

export function ConfirmAction({
  title,
  name,
  onConfirm,
  children,
}: {
  title: string;
  name: string;
  onConfirm: () => Promise<void>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title={title}
        aria-label={title}
        onClick={() => setOpen(true)}
      >
        {children}
      </Button>
      {open && (
        <ConfirmDialog
          open={open}
          title={title}
          description={name}
          variant="destructive"
          loading={loading}
          onOpenChange={setOpen}
          onConfirm={async () => {
            setLoading(true);
            try {
              await onConfirm();
            } finally {
              setLoading(false);
              setOpen(false);
            }
          }}
        />
      )}
    </>
  );
}

export function CreateButton({ children }: { children: ReactNode }) {
  return (
    <Button type="submit" className="w-full rounded-xl font-semibold">
      <Plus className="w-4 h-4" />
      {children}
    </Button>
  );
}
