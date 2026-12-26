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
import { ExternalLink, Link2, Trash2, X } from "lucide-react";
import type { PresentationLink } from "@meetstack/contracts";

interface RemoteLinksDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  links: PresentationLink[];
  linkTitleInput: string;
  onLinkTitleInputChange: (val: string) => void;
  linkUrlInput: string;
  onLinkUrlInputChange: (val: string) => void;
  editingLinkId: string | null;
  onStartEdit: (link: PresentationLink) => void;
  onCancelEdit: () => void;
  onDeleteLink: (linkId: string) => void;
  onSubmit: (e: FormEvent) => void;
  isAddingLink: boolean;
}

export function RemoteLinksDialog({
  open,
  onOpenChange,
  links,
  linkTitleInput,
  onLinkTitleInputChange,
  linkUrlInput,
  onLinkUrlInputChange,
  editingLinkId,
  onStartEdit,
  onCancelEdit,
  onDeleteLink,
  onSubmit,
  isAddingLink,
}: RemoteLinksDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#181F1A] border-[#334139] rounded-2xl p-4 sm:p-5 max-w-md w-full max-h-[90vh] flex flex-col space-y-4 shadow-2xl overflow-hidden text-white">
        <DialogHeader className="pb-3 border-b border-[#334139] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-left">
              <div className="p-1.5 rounded-lg bg-[#5E9E8D]/20 text-[#A8C5AE] border border-[#5E9E8D]/30">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-white">
                  Links & Materiais
                </DialogTitle>
                <DialogDescription className="text-[11px] text-[#A1AAA2]">
                  Compartilhe links com a plateia em tempo real.
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="h-7 w-7 text-[#A1AAA2] hover:text-white hover:bg-[#28312B]"
              aria-label="Fechar modal"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-2.5 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2]">
                Título
              </label>
              <Input
                type="text"
                value={linkTitleInput}
                onChange={(e) => onLinkTitleInputChange(e.target.value)}
                placeholder="Ex: Repositório GitHub"
                required
                className="w-full px-3 py-2 rounded-xl bg-[#111513] border-[#334139] text-xs text-white placeholder-[#687369] focus:border-[#5E9E8D]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2]">
                URL
              </label>
              <Input
                type="text"
                value={linkUrlInput}
                onChange={(e) => onLinkUrlInputChange(e.target.value)}
                placeholder="https://..."
                required
                className="w-full px-3 py-2 rounded-xl bg-[#111513] border-[#334139] text-xs text-white placeholder-[#687369] focus:border-[#5E9E8D]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="submit"
              disabled={
                isAddingLink || !linkTitleInput.trim() || !linkUrlInput.trim()
              }
              className="flex-1 bg-[#5E9E8D] hover:bg-[#4e8a7a] text-[#0B0F0C] font-bold text-xs"
            >
              {isAddingLink
                ? "Salvando..."
                : editingLinkId
                  ? "Salvar Alterações"
                  : "Adicionar Link à Apresentação"}
            </Button>
            {editingLinkId && (
              <Button
                type="button"
                variant="secondary"
                onClick={onCancelEdit}
                className="bg-[#28312B] hover:bg-[#334139] text-xs font-semibold text-zinc-300"
              >
                Cancelar
              </Button>
            )}
          </div>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2 pt-2 border-t border-[#334139]/60">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#A1AAA2] font-bold">
            Links publicados ({links.length})
          </div>
          {links.length === 0 ? (
            <p className="text-xs text-zinc-500 italic py-4 text-center">
              Nenhum link adicionado ainda.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {links.map((link) => (
                <div
                  key={link.id}
                  className={`p-2.5 rounded-xl bg-[#111513] border flex items-center justify-between gap-2 text-xs transition-colors ${
                    editingLinkId === link.id
                      ? "border-[#5E9E8D]"
                      : "border-[#334139]"
                  }`}
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 group"
                  >
                    <div className="font-semibold text-white truncate group-hover:text-[#A8C5AE] flex items-center gap-1">
                      <span className="truncate">{link.title}</span>
                      <ExternalLink className="w-3 h-3 text-[#A1AAA2] shrink-0" />
                    </div>
                    <div className="text-[10px] font-mono text-[#A8C5AE]/80 truncate">
                      {link.url}
                    </div>
                  </a>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onStartEdit(link)}
                      className="h-7 px-2 bg-[#1D2420] hover:bg-[#28312B] border-[#334139] text-[10px] font-semibold text-zinc-200"
                      title="Editar link"
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteLink(link.id)}
                      className="h-7 w-7 bg-[#1D2420] hover:bg-red-500/20 border border-[#334139] hover:border-red-500/40 text-zinc-400 hover:text-red-400"
                      title="Excluir link"
                      aria-label="Excluir link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
