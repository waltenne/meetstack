import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Tv, Gift, Server, Layers } from "lucide-react";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@meetstack/ui";

export function DocsView() {
  const { t, i18n } = useTranslation(["docs", "common"]);
  const [activeTab, setActiveTab] = useState("guide");
  const isEnglish = i18n.language === "en";

  return (
    <div className="max-w-4xl space-y-8 animate-in fade-in-0 duration-200">
      {/* Intro */}
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold">
          <BookOpen className="w-3.5 h-3.5" />
          <span>{t("docs:badge", "MeetStack Event OS")}</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          {t("docs:title", "Documentação & Guias de Operação")}
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {t(
            "docs:subtitle",
            "Instruções práticas de uso para organizadores de eventos e especificações arquiteturais para desenvolvimento e extensão de novos módulos.",
          )}
        </p>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="grid grid-cols-3 w-full max-w-lg">
          <TabsTrigger value="guide" className="text-xs">
            {t("docs:tabs.guide", "Guia do Organizador")}
          </TabsTrigger>
          <TabsTrigger value="architecture" className="text-xs">
            {t("docs:tabs.architecture", "Arquitetura Técnica")}
          </TabsTrigger>
          <TabsTrigger value="infra" className="text-xs">
            {t("docs:tabs.infra", "Infraestrutura & DR")}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Guia do Organizador */}
        <TabsContent value="guide" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Live Presentations Guide */}
            <Card className="border border-border">
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                    <Tv className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base">
                      Live Presentations
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {isEnglish
                        ? "Stage, Slides and Remote Control"
                        : "Palco, Slides e Controle Remoto"}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground leading-relaxed">
                <p>
                  <strong>{isEnglish ? "1. Create or Load Deck:" : "1. Criar ou Carregar Deck:"}</strong>{" "}
                  {isEnglish
                    ? "Use the manager to load the demo deck or compose slides with images, titles and speaker notes."
                    : "Use o gerenciador para carregar o deck de demonstração ou compor seus próprios slides com suporte a imagens, títulos e notas do orador."}
                </p>
                <p>
                  <strong>{isEnglish ? "2. Start Session:" : "2. Iniciar Sessão:"}</strong>{" "}
                  {isEnglish
                    ? "Starting generates a 6-character code with isolated administrative tokens."
                    : "Ao iniciar, um código de 6 caracteres é gerado com tokens administrativos independentes."}
                </p>
                <p>
                  <strong>{isEnglish ? "3. Open Stage:" : "3. Abrir o Telão:"}</strong>{" "}
                  {isEnglish ? "Open " : "Abra a rota "}
                  <code className="text-cyan-400 font-mono">/stage/:code</code>{" "}
                  {isEnglish
                    ? "in fullscreen on the projector. Images preload to work offline during Wi-Fi drops."
                    : "em tela cheia no projetor. As imagens são pré-carregadas para funcionar offline se houver queda de Wi-Fi."}
                </p>
                <p>
                  <strong>{isEnglish ? "4. Mobile Remote:" : "4. Controle pelo Celular:"}</strong>{" "}
                  {isEnglish ? "Open " : "Abra a rota "}
                  <code className="text-cyan-400 font-mono">/remote/:code</code>{" "}
                  {isEnglish
                    ? "on your phone to navigate slides, read private speaker notes and track the timer."
                    : "no smartphone para navegar os slides, ler notas privadas de orador e monitorar o cronômetro."}
                </p>
                <p>
                  <strong>{isEnglish ? "5. Audience Engagement:" : "5. Interação da Plateia:"}</strong>{" "}
                  {isEnglish ? "Show the QR code so attendees join " : "Mostre o QR code na tela para que os participantes acessem "}
                  <code className="text-cyan-400 font-mono">
                    /session/:code
                  </code>{" "}
                  {isEnglish
                    ? "to vote in live polls and send instant reactions."
                    : "e enviem reações ao vivo e participem de enquetes."}
                </p>
              </CardContent>
            </Card>

            {/* Live Raffle Guide */}
            <Card className="border border-border">
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Live Raffle</CardTitle>
                    <CardDescription className="text-xs">
                      {isEnglish
                        ? "Real-time Raffles on Stage"
                        : "Sorteios ao Vivo e Aleatoriedade Segura"}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground leading-relaxed">
                <p>
                  <strong>{isEnglish ? "1. Create Raffle:" : "1. Criar o Sorteio:"}</strong>{" "}
                  {isEnglish
                    ? "Set the prize title and quantity of winners in the organizer panel."
                    : "Defina o título do prêmio e quantidade de ganhadores por rodada no painel do organizador."}
                </p>
                <p>
                  <strong>{isEnglish ? "2. Show Check-in Stage:" : "2. Projetar Telão de Inscrições:"}</strong>{" "}
                  {isEnglish
                    ? "The stage displays the high-res QR code and animated wall where attendee names appear live."
                    : "O telão exibe o QR code em alta resolução e o mural animado onde os nomes dos inscritos aparecem instantaneamente."}
                </p>
                <p>
                  <strong>{isEnglish ? "3. Close Entries:" : "3. Fechar Inscrições:"}</strong>{" "}
                  {isEnglish
                    ? "Closing check-in confirms eligible participants and arms the suspense wheel."
                    : "Ao encerrar as entradas, o painel confirma o número de elegíveis e prepara a roleta."}
                </p>
                <p>
                  <strong>{isEnglish ? "4. Trigger Draw:" : "4. Disparar Sorteio:"}</strong>{" "}
                  {isEnglish
                    ? "The roulette animation slows down synchronized with the backend via cryptographic Fisher-Yates."
                    : "A animação da roleta desacelera sincronizada com o backend. O servidor é a autoridade absoluta dos ganhadores."}
                </p>
                <p>
                  <strong>{isEnglish ? "5. Reveal & Celebration:" : "5. Revelação e Pódio:"}</strong>{" "}
                  {isEnglish
                    ? "The stage celebrates winners with confetti and updates the winner's phone instantly."
                    : "O telão celebra os vencedores com confetes e exibe o histórico de rodadas para auditoria."}
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Arquitetura Técnica */}
        <TabsContent value="architecture" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                {isEnglish ? "Modularity Principles" : "Princípios de Modularidade"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isEnglish
                  ? "How modules communicate without direct tight coupling"
                  : "Como os módulos se comunicam sem acoplamento direto"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-muted-foreground leading-relaxed">
              <p>
                {isEnglish
                  ? "MeetStack adopts a layered architecture structured in a TypeScript monorepo managed with "
                  : "O MeetStack adota uma arquitetura em camadas estruturada em um monorepo TypeScript gerenciado com "}
                <strong>pnpm workspaces</strong> {isEnglish ? "and" : "e"} <strong>Turborepo</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-foreground">
                    packages/contracts:
                  </strong>{" "}
                  {isEnglish
                    ? "Universal Zod contracts, validation schemas and shared types between frontends and APIs."
                    : "Contratos Zod universais, schemas de validação e tipos compartilhados entre frontends e APIs."}
                </li>
                <li>
                  <strong className="text-foreground">packages/core:</strong>{" "}
                  {isEnglish
                    ? "Session services, PostgreSQL persistence via Drizzle ORM, Redis coordination and S3 adapters."
                    : "Serviços de sessão, persistência PostgreSQL com Drizzle ORM, cache Redis e adaptadores S3."}
                </li>
                <li>
                  <strong className="text-foreground">packages/ui:</strong>{" "}
                  {isEnglish
                    ? "Centralized shadcn/ui design system, semantic tokens and accessible components."
                    : "Design system centralizado baseado em shadcn/ui, tokens semânticos e componentes acessíveis."}
                </li>
                <li>
                  <strong className="text-foreground">modules/*:</strong>{" "}
                  {isEnglish
                    ? "Independent domain modules (live-presentations, live-raffle) containing business rules and realtime views."
                    : "Módulos de domínio independentes (live-presentations, live-raffle), contendo regras de negócio, clientes realtime e views visuais."}
                </li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Infraestrutura & DR */}
        <TabsContent value="infra" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Server className="w-5 h-5 text-primary" />
                {isEnglish
                  ? "Local-First Operation & Disaster Recovery"
                  : "Operação Local-First & Disaster Recovery"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isEnglish
                  ? "Standard Docker environment and cryptographic backup routines"
                  : "Ambiente Docker padrão e rotinas de backup criptográfico"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-muted-foreground leading-relaxed">
              <p>
                {isEnglish
                  ? "The default environment runs 100% isolated in Docker without cloud service dependencies:"
                  : "O ambiente padrão roda 100% isolado em Docker sem dependência de serviços em nuvem:"}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-accent/40 border border-border">
                  <span className="font-semibold text-foreground block">
                    PostgreSQL 16
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {isEnglish ? "Relational persistence" : "Persistência relacional"}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-accent/40 border border-border">
                  <span className="font-semibold text-foreground block">
                    Redis 7
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {isEnglish ? "Cache & Coordination" : "Cache & Coordenação"}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-accent/40 border border-border">
                  <span className="font-semibold text-foreground block">
                    RustFS
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Object Storage S3
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-border space-y-2">
                <span className="font-semibold text-foreground block">
                  {isEnglish
                    ? "Disaster Recovery Commands (Makefile):"
                    : "Comandos de Recuperação de Desastres (Makefile):"}
                </span>
                <div className="space-y-1 font-mono text-[11px] bg-muted/60 p-3 rounded-lg border border-border">
                  <div>
                    <strong className="text-emerald-400">make backup</strong> —{" "}
                    {isEnglish
                      ? "PostgreSQL dump and RustFS object archive with SHA-256 manifest."
                      : "Dump do PostgreSQL e compactação de objetos do RustFS com manifesto SHA-256."}
                  </div>
                  <div>
                    <strong className="text-emerald-400">
                      make backup-verify
                    </strong>{" "}
                    —{" "}
                    {isEnglish
                      ? "Integrity validation of dump and individual checksums."
                      : "Validação de integridade do dump e checksums individuais."}
                  </div>
                  <div>
                    <strong className="text-emerald-400">
                      make restore-test
                    </strong>{" "}
                    —{" "}
                    {isEnglish
                      ? "Non-destructive drill in isolated database with reconciliation."
                      : "Drill não-destrutivo em banco de dados isolado com reconciliação."}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default DocsView;
