import { Button, Input } from "@meetstack/ui";
import { motion } from "framer-motion";
import { Loader2, Sparkles, Ticket, UserPlus } from "lucide-react";
import { normalizeCode } from "../sorteioClient.js";
import { screenVariants } from "./types.js";
import { FieldLabel, inputClass } from "./formHelpers.js";

export function CreateScreen({
  loading,
  onCreate,
  manualCode,
  setManualCode,
  onParticipantLoad,
}: {
  loading: boolean;
  onCreate: () => void;
  manualCode: string;
  setManualCode: (code: string) => void;
  onParticipantLoad: (e: React.FormEvent) => void;
}) {
  return (
    <motion.main
      variants={screenVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className="relative overflow-hidden bg-[var(--color-background)] px-4 py-6 md:py-8"
    >
      <section className="section-surface relative mx-auto max-w-2xl border border-[var(--color-border)] p-4 shadow-sm md:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="eyebrow w-fit">Sorteio ao vivo</span>
          <Button
            type="button"
            onClick={onCreate}
            disabled={loading}
            className="primary-cta w-full gap-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Sparkles size={18} />
            )}
            Gerar código
          </Button>
        </div>

        <div className="my-4 h-px bg-[var(--color-border)]" />

        <form onSubmit={onParticipantLoad} className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-badge-bg)] text-[var(--color-accent)]">
              <UserPlus size={19} />
            </span>
            <div>
              <h2 className="font-bold leading-tight text-[var(--color-text)]">
                Participar
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Entre com o código exibido no telão.
              </p>
            </div>
          </div>

          <div>
            <FieldLabel label="Código do sorteio" />
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Input
                type="text"
                value={manualCode}
                onChange={(event) =>
                  setManualCode(normalizeCode(event.target.value))
                }
                className={`${inputClass()} font-mono uppercase tracking-[0.18em]`}
                maxLength={6}
                placeholder="6SXM9H"
                required
              />
              <Button type="submit" className="secondary-cta gap-2 px-5">
                <Ticket size={18} />
                Entrar
              </Button>
            </div>
          </div>
        </form>
      </section>
    </motion.main>
  );
}
