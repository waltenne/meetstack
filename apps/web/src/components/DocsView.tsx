import { BookOpen, Code2, Layers } from "lucide-react";

export function DocsView() {
  return (
    <div className="max-w-4xl space-y-10">
      {/* Intro */}
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Arquitetura do MeetStack</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          Fundação Arquitetural e Guia de Extensão
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          O MeetStack foi concebido com modularidade real. Cada ferramenta
          funciona como um módulo de domínio independente que não depende nem
          importa serviços internos de outras ferramentas.
        </p>
      </div>

      {/* 4 Grandes Domínios */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Layers className="w-5 h-5 text-primary" />
          Visão de Longo Prazo — Os 4 Grandes Domínios
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-card border border-border space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                1. Live Engagement
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Ativo no MVP (Fase 0)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Apresentações dinâmicas, sorteios ao vivo, quizzes, enquetes e
              interação com a plateia em tempo real.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-2 opacity-75">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                2. ERP de Eventos
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                Fases Futuras (Não implementado)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Planejamento orçamentário, fornecedores, contratação de espaços,
              tarefas e finanças operacionais.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-2 opacity-75">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                3. CRM de Eventos
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                Fases Futuras (Não implementado)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Relacionamento contínuo com patrocinadores, palestrantes,
              parceiros e participantes entre edições.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-card border border-border space-y-2 opacity-75">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                4. Event Management
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                Fases Futuras (Não implementado)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Inscrições, credenciamento na portaria, grade de palestras, salas
              e coordenação de voluntários.
            </p>
          </div>
        </div>
      </div>

      {/* Como Adicionar uma Nova Ferramenta */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Code2 className="w-5 h-5 text-primary" />
          Como Adicionar uma Nova Ferramenta ao MeetStack
        </h2>
        <div className="p-6 rounded-xl bg-card border border-border space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Adicionar uma nova ferramenta exige apenas 6 passos bem delimitados,
            sem alterar a arquitetura interna do núcleo da aplicação:
          </p>

          <ol className="space-y-3 text-xs text-foreground">
            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                1
              </span>
              <div>
                <strong>
                  Criar o novo pacote em{" "}
                  <code>modules/&lt;nome-do-modulo&gt;</code>:
                </strong>
                <p className="text-muted-foreground mt-0.5">
                  Organize o módulo respeitando a separação entre{" "}
                  <code>domain</code>, <code>application</code>,{" "}
                  <code>infrastructure</code> e <code>presentation</code>.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                2
              </span>
              <div>
                <strong>
                  Declarar o Manifesto Tipado (<code>manifest.ts</code>):
                </strong>
                <p className="text-muted-foreground mt-0.5">
                  Especifique <code>id</code>, <code>name</code>,{" "}
                  <code>version</code>, <code>category</code>, <code>icon</code>
                  , <code>routes</code>, <code>capabilities</code> e{" "}
                  <code>runtime</code> usando os contratos de{" "}
                  <code>@meetstack/contracts</code>.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                3
              </span>
              <div>
                <strong>
                  Implementar as Regras de Domínio e Casos de Uso:
                </strong>
                <p className="text-muted-foreground mt-0.5">
                  Isole as regras de negócio sem importar módulos vizinhos.
                  Utilize contratos compartilhados do Core para sessões e
                  mensagens realtime.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                4
              </span>
              <div>
                <strong>Construir a Interface Apresentável:</strong>
                <p className="text-muted-foreground mt-0.5">
                  Implemente o shell visual reutilizando os componentes e tokens
                  de acessibilidade de <code>@meetstack/ui</code>.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                5
              </span>
              <div>
                <strong>Registrar no Catálogo do Core (Build Time):</strong>
                <p className="text-muted-foreground mt-0.5">
                  Adicione o manifesto ao <code>ModuleRegistry</code>. O
                  catálogo e a API descobrem a ferramenta automaticamente.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold">
                6
              </span>
              <div>
                <strong>Adicionar Testes Unitários e de Integração:</strong>
                <p className="text-muted-foreground mt-0.5">
                  Valide a integridade do manifesto com Vitest e a
                  navegabilidade com Playwright.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
