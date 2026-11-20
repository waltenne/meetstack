# 00 — Sumário Executivo: Planejamento da Reestruturação Completa de UI/UX com shadcn/ui

## 1. Visão Geral

O **MeetStack Event OS** é uma plataforma modular de alta performance projetada para orquestrar eventos técnicos presenciais, meetups, workshops e conferências. A plataforma oferece ferramentas críticas de engajamento em tempo real:

- **Live Presentations:** Apresentações dinâmicas, controle móvel do orador, projeção limpa em telão e interatividade com a plateia em tempo real, com resiliência para operar offline no palco.
- **Live Raffle:** Sorteios ao vivo com revelação dramática, garantia de aleatoriedade, prevenção de fraudes e suporte à entrada massiva de participantes.

Este documento estabelece o plano diretor arquitetural e de design para a **reestruturação visual e de experiência (UI/UX)** do MeetStack, adotando a linguagem de design **shadcn/ui** (estilo **Nova**, tema **Neutral Dark**, tipografia **Inter** e iconografia **Lucide**).

---

## 2. Diagnóstico das Dores em Ambientes Reais de Eventos

A auditoria em campo e testes de estresse revelaram que as ferramentas apresentavam falhas operacionais críticas quando submetidas às condições reais de eventos de tecnologia:

1. **Falha de Conectividade em Massa (Live Raffle):**
   - O sorteio dependia exclusivamente de os participantes acessarem uma URL via QR Code para se cadastrarem.
   - Em locais com sinal 4G/5G degradado ou Wi-Fi saturado por centenas de aparelhos, os participantes não conseguiam se registrar, inviabilizando o sorteio.
   - A falta de suporte para **importação de CSV (ex: lista do Sympla/Meetup.com)**, **colagem manual de nomes** ou **sorteio por faixa numérica (1 a N)** tornava o sistema inoperante em emergências de rede.
   - _Solução Arquitetural:_ Integração direta do padrão híbrido validado no projeto de referência `123123123123123` (`LocalRafflePanel` com PapaParse, Web Audio API procedural sem dependência de assets remotos, e ticker rolante de palco).

2. **Distorção Visual e Falha de Projeção (Live Presentations):**
   - O telão de apresentações utilizava dimensões baseadas em unidades de viewport CSS (`vh`/`vw`), sofrendo distorções graves e quebras de quebra de linha quando conectado a projetores HDMI/VGA legados (720p, 1080p, 4:3, 16:10).
   - Ausência de um canvas virtual de resolução fixa gerava inconsistência visual entre a tela do orador e o telão.
   - Desconexões momentâneas do Wi-Fi travavam o avanço de slides e derrubavam o estado do orador.
   - _Solução Arquitetural:_ Adoção da arquitetura de projeção do `talkinloop`, com viewport virtual fixo de **1600x900**, escalonamento dinâmico via `transform: scale(min(scaleX, scaleY))`, teleprompter integrado com notas do orador, apontador laser virtual via WebSocket e canal local de sincronização `BroadcastChannel` para ambientes multi-janela no mesmo notebook.

---

## 3. Diretrizes do Design System (shadcn/ui Nova + Neutral Dark)

A reformulação unifica toda a suíte sob uma estética moderna, profissional e austera, inspirada em ferramentas de engenharia de alta densidade (Vercel, Linear, Raycast):

| Token / Atributo       | Especificação Técnica                                                                                                                              | Propósito / Aplicação                                              |
| :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| **Estilo**             | **Nova** (Bordas nítidas de 1px, cantos suavemente arredondados `rounded-lg`, foco em tipografia e microinterações táteis)                         | Densidade de informação e ergonomia para operadores de eventos     |
| **Paleta Base**        | **Neutral Dark** (`#09090B` fundo, `#18181B` cartões/superfícies, `#27272A` bordas/divisores, `#71717A` texto atenuado, `#FAFAFA` texto principal) | Evita poluição luminosa em ambientes escuros de auditório          |
| **Acentos Semânticos** | **Blue** (`#3B82F6` / `#60A5FA` para Live Presentations)<br>**Violet** (`#8B5CF6` / `#A78BFA` para Live Raffle)                                    | Identificação visual imediata de qual ferramenta está ativa        |
| **Tipografia**         | **Inter** com numerais tabulares (`tabular-nums`) para contadores, cronômetros e tickers                                                           | Leiturabilidade absoluta à distância e ausência de salto de layout |
| **Iconografia**        | **Lucide Icons** com stroke uniforme de 1.5px / 16-20px                                                                                            | Consistência geométrica em botões, abas e indicadores de status    |

---

## 4. Arquitetura dos 4 Layouts Modulares

Para erradicar a mistura de contextos administrativos e exibições públicas, a aplicação estabelece 4 shells de layout independentes:

```mermaid
flowchart TD
    subgraph Core ["MeetStack Event OS"]
        A[DashboardLayout] -->|Rotas: /, /catalog, /docs, /deck-manager, /raffle-host| B(Operador & Organizador)
        C[StageLayout] -->|Rotas: /stage/:code, /raffle/stage/:code| D(Projetores & Telões 16:9)
        E[AudienceLayout] -->|Rotas: /session/:code, /raffle/join/:code| F(Smartphones do Público)
        G[RemoteLayout] -->|Rotas: /remote/:code| H(Orador / Apresentador)
    end

    B -.->|Gerencia e monitora| D
    H -.->|Avança slides e laser| D
    F -.->|Envia reações e participa| D
```

1. **DashboardLayout:** Barra superior com seletor de tema e monitoramento em tempo real da saúde da infraestrutura (`/health`), navegação lateral retrátil e área central para catalogação e gerenciamento.
2. **StageLayout:** Canvas puro sem menus, headers, barras de rolagem ou rodapés. Foco total no conteúdo, proporção 16:9 bloqueada e visibilidade a 20 metros de distância.
3. **AudienceLayout:** Aplicação web ultra-leve para navegadores mobile de baixa capacidade (iOS Safari, Android Chrome). Tempo de carregamento inferior a 1 segundo, sem scripts desnecessários.
4. **RemoteLayout:** Interface de controle com ergonomia para operação com uma só mão (polegar), botões gigantes (≥ 60px de altura), feedback tátil (haptic vibration) e proteção contra toques acidentais.

---

## 5. Estratégia de Transição e Qualidade

- **Faseamento em 11 Etapas:** Migração estritamente incremental, garantindo que o sistema atual permaneça 100% funcional e estável durante cada etapa do processo.
- **Critério de Zero Regressão:** Todos os 14 testes ponta-a-ponta (Playwright E2E) e as suítes de testes unitários do backend (Fastify) e contratos de banco (Drizzle) devem passar sem qualquer degradação.
- **Isolamento de Segurança:** Eliminação completa de tokens administrativos de strings de consulta (`?token=`) ou códigos QR, protegendo sessões públicas contra sequestro de comando.
