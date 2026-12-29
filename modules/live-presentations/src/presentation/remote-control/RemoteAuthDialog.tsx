import type { FormEvent } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
} from "@meetstack/ui";
import { Key } from "lucide-react";

interface RemoteAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  manualTokenInput: string;
  onManualTokenInputChange: (val: string) => void;
  pairExchangeError: string | null;
  isExchangingPair: boolean;
  onSubmit: (e: FormEvent) => void;
}

export function RemoteAuthDialog({
  open,
  onOpenChange,
  manualTokenInput,
  onManualTokenInputChange,
  pairExchangeError,
  isExchangingPair,
  onSubmit,
}: RemoteAuthDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-zinc-900 border-zinc-800 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl text-white">
        <DialogHeader className="text-left">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <Key className="w-4 h-4 text-blue-400" aria-hidden="true" />
            <span>Token de Acesso do Orador</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-400">
            Insira o token recebido ao iniciar a sessão no Deck Manager para
            habilitar controle restrito:
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <Input
            type="text"
            autoFocus
            value={manualTokenInput}
            onChange={(e) => onManualTokenInputChange(e.target.value.trim())}
            placeholder="Código de pareamento (ex: A1B2C3D4E5F6)"
            className="w-full px-3 py-2 bg-zinc-950 border-zinc-800 rounded-lg text-xs font-mono text-white placeholder-zinc-400 focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="Código de pareamento ou credencial remota"
            aria-invalid={Boolean(pairExchangeError)}
            aria-describedby={
              pairExchangeError ? "remote-pairing-error" : undefined
            }
          />
          {pairExchangeError && (
            <p
              id="remote-pairing-error"
              role="alert"
              className="text-xs text-rose-400"
            >
              {pairExchangeError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isExchangingPair || !manualTokenInput}
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
            >
              {isExchangingPair ? "Pareando..." : "Conectar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
