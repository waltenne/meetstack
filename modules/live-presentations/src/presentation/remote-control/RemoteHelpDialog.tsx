import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@meetstack/ui";
import { HelpCircle, X } from "lucide-react";

interface RemoteHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SHORTCUTS = [
  { label: "Avançar slide", key: "→ ou Espaço" },
  { label: "Voltar slide", key: "←" },
  { label: "Pausar / Blackout", key: "B" },
  { label: "Abrir / Fechar Enquete", key: "P" },
  { label: "Tela Cheia (Telão)", key: "F" },
];

export function RemoteHelpDialog({
  open,
  onOpenChange,
}: RemoteHelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#1D2420] border-[#334139] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl text-white">
        <DialogHeader className="pb-2 border-b border-[#334139]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-left">
              <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#A8C5AE]" />
                <span>Atalhos de Teclado</span>
              </DialogTitle>
              <DialogDescription className="sr-only">
                Lista de atalhos de teclado do controle remoto
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="h-7 w-7 text-[#A1AAA2] hover:text-white"
              aria-label="Fechar atalhos"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-2 text-xs text-[#F1F3EE]">
          {SHORTCUTS.map((s) => (
            <div
              key={s.label}
              className="flex justify-between items-center py-1"
            >
              <span>{s.label}</span>
              <kbd className="px-2 py-0.5 rounded bg-black/40 border border-[#334139] font-mono text-[11px]">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="pt-2 text-right">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="bg-[#28312B] hover:bg-[#334139] text-xs font-semibold text-white"
          >
            Entendido
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
