# ADR 012: Live Presentations MVP, Sincronização em Tempo Real e Telão Offline-First

## Status

Aceito

## Contexto

O MeetStack é um Event OS modular para comunidades técnicas e conferências. Após a entrega do Live Raffle com persistência e realtime, o objetivo da Fase 06 foi implementar o MVP do módulo **Live Presentations**, inspirado nos requisitos de palco do Talk in Loop.

Em eventos de tecnologia, a instabilidade da conexão Wi-Fi nos auditórios é um risco crítico para o palestrante. Se a apresentação depender exclusivamente de uma conexão remota contínua com a API ou túnel, uma oscilação na rede externa pode congelar a projeção no telão, prejudicando a apresentação.

Além disso, a interação ao vivo com a plateia (via QR Code) exige canais dinâmicos para envio de reações e links, mantendo confidencialidade absoluta das notas do orador e dos slides futuros.

## Decisões Arquiteturais

### 1. Quatro Interfaces Especializadas e Desacopladas

O módulo Live Presentations foi dividido em 4 interfaces especializadas:

- **Deck Manager (`DeckManager.tsx`):** Criação e edição de apresentações, reordenação de slides, marcação Markdown, tipos visuais (`markdown`, `code`, `quote`, `split`, `image`), definição de notas de orador, tempos estimados e início da sessão ao vivo. Apresentação demo de 5 slides inclusa.
- **Telão / Stage (`StageView.tsx`):** Projeção em tela cheia com proporção 16:9 (`aspect-video`), revelação progressiva de fragmentos/passos (`currentStepIndex`), modo Blackout instantâneo (tecla `B`), QR Code dinâmico gerado pelo `PublicUrlResolver`, recepção de reações em lote e animações de emojis flutuantes.
- **Controle Remoto do Orador (`RemoteControlView.tsx`):** Interface mobile-first para o palestrante, autenticada via `Host Token`. Fornece teleprompter com notas de orador em destaque, cronômetro de pacing com indicador de desvio de tempo, botões de avanço e recuo no polegar, alternância de blackout e liberação de links úteis.
- **Tela do Participante / Plateia (`AudienceView.tsx`):** Acesso mobile via QR Code (`/session/:code`). Exibe apenas o título do slide atual e do deck, botões de reação ao vivo (🔥, 👏, ❤️, 🚀, 💡, 🎉) com feedback tátil e lista de links compartilhados pelo palestrante.

### 2. Garantia Offline-First no Telão (Stage Resilience)

Para garantir que o palco nunca congele por perda de rede externa:

- Ao iniciar ou carregar uma sessão, o telão salva a íntegra do deck no armazenamento local (`meetstack_stage_cache_${code}`).
- Se houver perda de conexão externa, queda de túnel ou falha na API, o telão entra automaticamente no modo **Offline (Modo Palco Local)**.
- Todos os controles por teclado continuam operando 100% no navegador local:
  - `ArrowRight` / `Space` / `PageDown`: avança passos progressivos ou avança para o próximo slide.
  - `ArrowLeft` / `Backspace` / `PageUp`: recua passos ou slide anterior.
  - Tecla `B`: alterna modo Blackout localmente (tela 100% preta).
  - Tecla `F`: alterna tela cheia.
  - Cronômetro local continua medindo o tempo decorrido sem sobressaltos.
- Ao restabelecer a conectividade, o telão reconecta via Socket.IO e reconcilia o estado suavemente sem saltos bruscos indesejados.

### 3. Isolamento Estrito de Notas de Orador e Slides Futuros

- O contrato de sessão diferencia `PresentationSessionState` (privado ao host) de `PresentationPublicState` (público à plateia e telão).
- As notas de orador (`speakerNotes`) e a visualização prévia de slides futuros são filtradas na camada de aplicação e nunca chegam aos eventos ou snapshots consumidos pela plateia.
- A autenticação do orador no backend e no gateway Socket.IO exige validação por `Bearer <Host Token>` (ou hash seguro de 64 caracteres hexadecimais).

### 4. Persistência e Realtime Compartilhados

- Schema PostgreSQL expandido com a tabela `presentation_decks` e extensão da tabela `presentations` com referências a deck, índices de navegação, status de blackout e links compartilhados.
- Repositórios com dupla implementação: `PostgresPresentationRepository` para produção e `InMemoryPresentationRepository` para ambientes efêmeros/testes.
- Eventos Socket.IO tipados sob a sala `presentation:session:${code}` com batelada de reações e limites de taxa para prevenir sobrecarga.

## Consequências

- A experiência de apresentação ao vivo torna-se imune a quedas de rede externa no palco.
- Participantes interagem instantaneamente sem login via QR Code.
- A integridade do Live Raffle e dos demais pacotes do monorepo foi preservada sem regressões, atingindo 100% de aprovação na suíte de testes unitários e E2E Playwright.
