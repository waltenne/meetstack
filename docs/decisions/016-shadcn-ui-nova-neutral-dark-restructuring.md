# ADR 016: Reestruturação Completa de UI/UX com shadcn/ui (Nova + Neutral Dark) e Resiliência em Eventos Reais

## Status

Aceito (Fase de Planejamento Aprovada)

## Contexto

Após a validação da primeira versão funcional do MeetStack Event OS (ADRs 001 a 015), testes de estresse operacionais e auditorias em ambientes reais de eventos técnicos revelaram fragilidades críticas na experiência do usuário e na estabilidade das ferramentas em tempo real:

1. **Vulnerabilidade de Rede no Live Raffle:** O sorteio dependia exclusivamente da entrada de participantes via leitura de QR Code em smartphones. Em locais com sinal 4G/5G degradado ou Wi-Fi saturado por centenas de desenvolvedores, os participantes não conseguiam se cadastrar, inviabilizando a atração. A ferramenta carecia de mecanismos imediatos de contingência local (importação de CSV do Sympla/Eventbrite, colagem manual de nomes ou sorteio por número de crachá 1..N).
2. **Distorção e Instabilidade Visual no Live Presentations:** A projeção de slides no telão utilizava unidades CSS fluidas (`vh`/`vw`), sofrendo graves deformações quando conectada a projetores com proporções heterogêneas (4:3, 16:10 ou resoluções sub-HD). Além disso, a falta de sincronização local multi-janela deixava o orador vulnerável a quedas de Wi-Fi.
3. **Inconsistência Visual e Ausência de Atmosfera:** O sorteio operava em silêncio absoluto no palco, sem tensão sonora ou dinamismo visual (ticker contínuo), dependendo de esforço vocal desmedido do mestre de cerimônias. A interface geral acumulava contrastes heterogêneos e componentes sem densidade adequada.

Para resolver estas deficiências de forma definitiva, realizou-se uma imersão arquitetural nos projetos de referência consolidados:

- **`talkinloop`:** Arquitetura de projeção com canvas fixo de **1600x900**, auto-scaling matemático via CSS `transform: scale`, teleprompter integrado no controle do orador, apontador laser virtual e sincronização local instantânea via `BroadcastChannel`.
- **`123123123123123`:** Painel híbrido de sorteio (`LocalRafflePanel`), importação de CSV via `papaparse`, deduplicação por similaridade Dice, esteira rolante de participantes acelerada por GPU (`RaffleStageTicker`) e síntese sonora procedural via **Web Audio API** sem arquivos externos de áudio.

---

## Decisões Arquiteturais

### 1. Padronização Visual no shadcn/ui (Estilo Nova + Neutral Dark)

- Adoção integral da especificação **shadcn/ui** com estilo **Nova** (alta densidade, bordas de 1px bem delineadas, cantos `rounded-lg` contidos).
- Paleta **Neutral Dark** padronizada:
  - Fundo absoluto: `#09090B`
  - Superfícies e Cards: `#18181B`
  - Bordas e divisores: `#27272A`
  - Texto atenuado: `#71717A`
  - Texto principal: `#FAFAFA`
- Acentos semânticos para distinção funcional:
  - **Blue (`#3B82F6`):** Live Presentations
  - **Violet (`#8B5CF6`):** Live Raffle
- Tipografia unificada em **Inter** com numerais tabulares (`tabular-nums`) obrigatórios em cronômetros, contadores e tickers para eliminar vibrações de layout a 60 FPS.

### 2. Projeção de Palco com Canvas Fixo 1600x900 (`CanvasScaler`)

- O telão (`StageView`) passa a renderizar exclusivamente um viewport virtual travado em **1600x900 pixels**.
- O componente `CanvasScaler` calcula em tempo real o fator de escala `Math.min(windowWidth / 1600, windowHeight / 900)` e aplica aceleração de hardware via CSS transform centralizado.
- Eliminação total de deformações em projetores 4:3 ou 16:10, preenchendo as sobras de tela com letterboxing preto neutro.
- QR Code dinâmico adaptativo: tamanho grande (240px) nos slides de capa e encerramento; tamanho mini (80px) discreto no rodapé durante os slides de conteúdo.

### 3. Painel Híbrido de Sorteio e Contingência Local (`LocalRafflePanel`)

- O organizador do sorteio conta com abas dedicadas para alternar entre "Participantes Online (QR Code)" e "Modo Local / Importação":
  - **Upload de CSV:** Processamento direto no navegador com `papaparse` e mapeamento de colunas.
  - **Colagem de Texto:** Entrada multilinhas para até 1.000 nomes colados em 1 segundo.
  - **Faixa Numérica:** Sorteio sequencial de crachás (1 a N).
- Deduplicação inteligente de nomes por similaridade Dice e algoritmo FNV-1a.
- Persistência contínua de todo o estado do sorteio em `localStorage`.

### 4. Efeitos Sonoros Procedurais via Web Audio API (`effects.ts`)

- Erradicação de dependências de arquivos de áudio remotos (`.mp3`/`.wav`) que frequentemente falham ao carregar em redes de auditório.
- Geração procedural de sons em tempo real:
  - Cliques de roleta com osciladores triangulares em rampa rápida.
  - Rufar de tambores gerado com ruído branco sintetizado e filtro passa-faixa.
  - Fanfarra triunfal em acorde de metais (Dó Maior) no momento da revelação do vencedor.

### 5. Sincronização Local Multi-Janela via `BroadcastChannel`

- Em computadores operando com dois monitores (laptop do orador + projetor estendido), o controle remoto e o telão comunicam-se nativamente via `new BroadcastChannel('meetstack_presentations')`.
- Latência de transição inferior a 1ms e imunidade total a desconexões de Wi-Fi ou falhas de servidor Socket.IO.

### 6. Desacoplamento dos 4 Layouts Modulares

- Separação estrita das cascas visuais:
  - `DashboardLayout`: Administração, catálogo de ferramentas e telemetria de `/health`.
  - `StageLayout`: Telão imersivo sem menus, sem rolagem e com ocultação de cursor.
  - `AudienceLayout`: Interface web leve para navegadores mobile de baixa capacidade.
  - `RemoteLayout`: Controle do orador com ergonomia para uma só mão, botão gigante de 80px e teleprompter.

### 7. Isolamento e Segurança de Tokens

- Proibição absoluta de transporte de credenciais (`hostToken`) em URLs, parâmetros de consulta (`?token=`) ou códigos QR públicos.
- O QR Code público direciona unicamente para as rotas canônicas de participantes (`/session/:code` e `/raffle/join/:code`).

---

## Consequências

### Positivas

- **Confiabilidade Extrema em Palco:** Apresentações e sorteios não dependem de internet estável no local do evento.
- **Leiturabilidade Impecável:** A projeção matemática 1600x900 garante fidelidade visual pixel-perfect em qualquer projetor.
- **Experiência Visual de Classe Mundial:** O tema Neutral Dark e as animações a 60 FPS elevam o padrão de sofisticação do MeetStack.
- **Acessibilidade Universal:** Conformidade rigorosa com WCAG 2.2 AA e respeito a `prefers-reduced-motion`.
- **Zero Regressão:** Planejamento em 11 fases incrementais garante estabilidade funcional contínua.

### Trade-offs e Mitigações

- **Política de Autoplay de Áudio:** O navegador pode suspender o `AudioContext` se não houver interação prévia.
  - _Mitigação:_ Inicialização atrelada ao clique de abertura do telão ou botão explícito de teste de áudio.
- **Memória em Listas Gigantes:** Importação de listas com mais de 5.000 participantes pode impactar a renderização do ticker.
  - _Mitigação:_ O `RaffleStageTicker` limita a janela visível no DOM e virtualiza as partículas de texto.
