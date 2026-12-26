import { useMemo, useState } from "react";
import {
  Gift,
  Plus,
  Search,
  Shuffle,
  Sliders,
  Palette,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  RotateCcw,
} from "lucide-react";
import {
  Badge,
  Button,
  Input,
  StudioHeader,
  StudioPreviewFrame,
  StudioShell,
  type PreviewTarget,
  Select,
} from "@meetstack/ui";

export interface DrawDraftConfig {
  id: string;
  title: string;
  eventName: string;
  winnersCount: number;
  excludePreviousWinners: boolean;
  celebrationStyle: "confetti" | "spotlight" | "minimal";
  themeTone: "primary" | "gold" | "emerald";
  prizes: string[];
  sampleParticipants: string[];
  sessionCode?: string;
  updatedAt: string;
}

interface DrawStudioViewProps {
  draft: DrawDraftConfig;
  onChange: (next: DrawDraftConfig) => void;
  onBack: () => void;
  onLaunchLive: (draft: DrawDraftConfig) => void;
}

const DEFAULT_SAMPLE_PARTICIPANTS = [
  "Ana Clara Silva",
  "Bruno Henrique",
  "Carla Mendes",
  "Diego Ferreira",
  "Eduarda Lima",
  "Felipe Rocha",
  "Gabriela Costa",
  "Henrique Alves",
];

export function DrawStudioView({
  draft,
  onChange,
  onBack,
  onLaunchLive,
}: DrawStudioViewProps) {
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget>("stage");
  const [inspectorTab, setInspectorTab] = useState<
    "rules" | "appearance" | "prizes"
  >("rules");
  const [participantSearch, setParticipantSearch] = useState("");
  const [newParticipant, setNewParticipant] = useState("");
  const [newPrize, setNewPrize] = useState("");

  // Isolated simulation state (never persisted to real backend draws)
  const [simulating, setSimulating] = useState(false);
  const [simulatedWinners, setSimulatedWinners] = useState<string[]>([]);

  const participants =
    draft.sampleParticipants.length > 0
      ? draft.sampleParticipants
      : DEFAULT_SAMPLE_PARTICIPANTS;

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter((p) => p.toLowerCase().includes(q));
  }, [participants, participantSearch]);

  const runIsolatedSimulation = () => {
    if (simulating || participants.length === 0) return;
    setSimulating(true);
    setSimulatedWinners([]);
    window.setTimeout(() => {
      const pool = [...participants];
      const count = Math.min(draft.winnersCount, pool.length);
      const picked: string[] = [];
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        const [winner] = pool.splice(idx, 1);
        if (winner) picked.push(winner);
      }
      setSimulatedWinners(picked);
      setSimulating(false);
    }, 900);
  };

  const addParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = newParticipant
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onChange({
      ...draft,
      sampleParticipants: [...participants, ...lines],
      updatedAt: new Date().toISOString(),
    });
    setNewParticipant("");
  };

  const addPrize = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPrize.trim();
    if (!clean) return;
    onChange({
      ...draft,
      prizes: [...draft.prizes, clean],
      updatedAt: new Date().toISOString(),
    });
    setNewPrize("");
  };

  const sidebarContent = (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-foreground">
            Participantes (Preview)
          </span>
          <Badge variant="secondary" className="text-[10px]">
            {participants.length}
          </Badge>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={participantSearch}
            onChange={(e) => setParticipantSearch(e.target.value)}
            placeholder="Filtrar participantes..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <form onSubmit={addParticipant} className="flex gap-1.5">
          <Input
            value={newParticipant}
            onChange={(e) => setNewParticipant(e.target.value)}
            placeholder="Nome ou lista por vírgula"
            className="h-8 text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-8 px-2"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>

        <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
          {filteredParticipants.map((name, idx) => (
            <div
              key={`${name}-${idx}`}
              className="flex items-center justify-between rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <span className="truncate text-foreground">{name}</span>
              <Button
                type="button"
                onClick={() =>
                  onChange({
                    ...draft,
                    sampleParticipants: participants.filter(
                      (_, i) => i !== idx,
                    ),
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="text-muted-foreground hover:text-destructive"
                aria-label="Remover participante"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const accentBg =
    draft.themeTone === "gold"
      ? "from-amber-500/20 via-card to-amber-500/5"
      : draft.themeTone === "emerald"
        ? "from-emerald-500/20 via-card to-emerald-500/5"
        : "from-primary/20 via-card to-primary/5";

  const canvasContent = (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="min-h-0 flex-1">
        <StudioPreviewFrame
          target={previewTarget}
          onTargetChange={setPreviewTarget}
          simulatedLabel="Simulação isolada — Não afeta sorteios reais"
          stageLabel="Telão"
          audienceLabel="Participante"
          toolbar={
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 text-xs"
                disabled={simulating}
                onClick={runIsolatedSimulation}
              >
                <Shuffle className="h-3 w-3" />
                {simulating ? "Sorteando..." : "Simular sorteio"}
              </Button>
              {simulatedWinners.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => setSimulatedWinners([])}
                >
                  <RotateCcw className="h-3 w-3" />
                </Button>
              )}
            </div>
          }
        >
          {previewTarget === "stage" ? (
            <div
              className={`flex h-full w-full flex-col items-center justify-between bg-gradient-to-br ${accentBg} p-6 text-center`}
            >
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                  {draft.eventName || "MeetStack Live Draw"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {draft.title || "Sorteio ao vivo"}
                </h2>
                {draft.prizes[0] && (
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/80 px-3 py-0.5 text-xs text-muted-foreground">
                    <Gift className="h-3.5 w-3.5 text-primary" />
                    Prêmio: {draft.prizes[0]}
                  </p>
                )}
              </div>

              <div className="my-auto w-full max-w-lg space-y-3">
                {simulating ? (
                  <div className="rounded-2xl border border-primary/40 bg-card/90 p-6 shadow-md">
                    <Sparkles className="mx-auto h-8 w-8 animate-spin text-primary" />
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      Selecionando {draft.winnersCount} vencedor(es)...
                    </p>
                  </div>
                ) : simulatedWinners.length > 0 ? (
                  <div className="space-y-2 rounded-2xl border border-primary/40 bg-card/95 p-5 shadow-lg">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                      <Trophy className="h-4 w-4" />
                      Vencedor(es) Simulado(s)
                    </div>
                    <div className="space-y-1.5">
                      {simulatedWinners.map((w, i) => (
                        <div
                          key={`${w}-${i}`}
                          className="rounded-xl border border-border bg-background px-4 py-2.5 text-lg font-bold text-foreground"
                        >
                          #{i + 1} · {w}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-card/70 p-6">
                    <Users className="mx-auto h-7 w-7 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium text-foreground">
                      {participants.length} participantes elegíveis no preview
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Clique em &ldquo;Simular sorteio&rdquo; para testar a
                      revelação visual.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex w-full items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                <span>
                  {draft.winnersCount} vencedor(es) por rodada ·{" "}
                  {draft.excludePreviousWinners
                    ? "Sem repetição"
                    : "Repetição permitida"}
                </span>
                <span>CSRNG Backend</span>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4 p-2">
              <div className="space-y-1.5">
                <Badge variant="secondary" className="text-[10px]">
                  Entrada no Sorteio
                </Badge>
                <h3 className="text-base font-bold text-foreground">
                  {draft.title || "Sorteio ao vivo"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Digite seu nome para entrar na lista de participantes desta
                  rodada.
                </p>
              </div>
              <div className="space-y-2.5">
                <Input placeholder="Seu nome completo" readOnly />
                <Button size="sm" className="w-full" disabled>
                  Participar do sorteio
                </Button>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                A seleção real usa aleatoriedade criptográfica
                (`node:crypto.randomInt`) no servidor.
              </div>
            </div>
          )}
        </StudioPreviewFrame>
      </div>
    </div>
  );

  const inspectorContent = (
    <div className="space-y-4">
      <div className="grid grid-cols-3 rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
        {[
          { id: "rules", label: "Regras", icon: Sliders },
          { id: "prizes", label: "Prêmios", icon: Gift },
          { id: "appearance", label: "Visual", icon: Palette },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = inspectorTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              onClick={() =>
                setInspectorTab(tab.id as "rules" | "prizes" | "appearance")
              }
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition-colors ${
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {inspectorTab === "rules" && (
        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-foreground">
              Título do sorteio
            </label>
            <Input
              value={draft.title}
              onChange={(e) =>
                onChange({
                  ...draft,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-foreground">
              Nome do evento
            </label>
            <Input
              value={draft.eventName}
              onChange={(e) =>
                onChange({
                  ...draft,
                  eventName: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-foreground">
              Vencedores por rodada
            </label>
            <Select
              value={draft.winnersCount}
              onChange={(e) =>
                onChange({
                  ...draft,
                  winnersCount: Number(e.target.value),
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
            >
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "vencedor" : "vencedores"}
                </option>
              ))}
            </Select>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
            <span>Excluir vencedores anteriores</span>
            <input
              type="checkbox"
              checked={draft.excludePreviousWinners}
              onChange={(e) =>
                onChange({
                  ...draft,
                  excludePreviousWinners: e.target.checked,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="accent-primary"
            />
          </label>
        </div>
      )}

      {inspectorTab === "prizes" && (
        <div className="space-y-3 text-xs">
          <form onSubmit={addPrize} className="flex gap-1.5">
            <Input
              value={newPrize}
              onChange={(e) => setNewPrize(e.target.value)}
              placeholder="Ex.: Ingresso VIP, Kit Swag..."
              className="h-8 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-8 px-2"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </form>
          {draft.prizes.length === 0 ? (
            <p className="text-muted-foreground">
              Nenhum prêmio cadastrado ainda.
            </p>
          ) : (
            <div className="space-y-1.5">
              {draft.prizes.map((p, idx) => (
                <div
                  key={`${p}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2"
                >
                  <span className="truncate font-medium text-foreground">
                    {idx + 1}. {p}
                  </span>
                  <Button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...draft,
                        prizes: draft.prizes.filter((_, i) => i !== idx),
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {inspectorTab === "appearance" && (
        <div className="space-y-3 text-xs">
          <div className="space-y-1.5">
            <label className="font-medium text-foreground">Tema do Telão</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["primary", "MeetStack"],
                  ["gold", "Ouro"],
                  ["emerald", "Esmeralda"],
                ] as const
              ).map(([tone, label]) => (
                <Button
                  key={tone}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...draft,
                      themeTone: tone,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className={`rounded-lg border px-2 py-2 font-medium transition-colors ${
                    draft.themeTone === tone
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-medium text-foreground">
              Animação de revelação
            </label>
            <Select
              value={draft.celebrationStyle}
              onChange={(e) =>
                onChange({
                  ...draft,
                  celebrationStyle: e.target
                    .value as DrawDraftConfig["celebrationStyle"],
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
            >
              <option value="confetti">Confetes + Destaque</option>
              <option value="spotlight">Spotlight</option>
              <option value="minimal">Minimalista</option>
            </Select>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <StudioShell
      sidebarTitle="Participantes"
      inspectorTitle="Inspector"
      header={
        <StudioHeader
          title={draft.title || "Novo Sorteio"}
          subtitle="Draw Studio"
          statusLabel={
            draft.sessionCode ? `Sessão ${draft.sessionCode}` : "Pronto"
          }
          saveState="saved"
          onBack={onBack}
          backLabel="Sorteios"
          onRunSession={() => onLaunchLive(draft)}
          runSessionLabel="Abrir Live Control Room"
        />
      }
      sidebar={sidebarContent}
      canvas={canvasContent}
      inspector={inspectorContent}
      footer={
        <>
          <span>
            {draft.winnersCount} vencedor(es) · {draft.prizes.length} prêmio(s)
          </span>
          <span>A animação nunca altera o CSRNG do servidor</span>
        </>
      }
    />
  );
}
