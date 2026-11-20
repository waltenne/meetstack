# 11 — Matriz de Riscos, Mitigações e Planos de Contingência (Rollback)

## 1. Identificação e Categorização de Riscos

A reformulação de UI/UX em um sistema operacional de eventos opera em um ambiente de alto estresse onde falhas técnicas ocorrem ao vivo na frente de centenas de pessoas. A matriz a seguir mapeia todos os riscos técnicos, operacionais e ergonômicos identificados, acompanhados de estratégias preventivas e planos de contingência imediatos.

---

## 2. Matriz Completa de Riscos

| ID      | Categoria      | Descrição do Risco                                                                                                                 | Prob. | Impacto | Estratégia de Mitigação Preventiva                                                                                                   | Plano de Contingência / Rollback Imediato                                                                                   |
| :------ | :------------- | :--------------------------------------------------------------------------------------------------------------------------------- | :---- | :------ | :----------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| **R01** | Operacional    | **Auditório sem Internet / Wi-Fi Congestionado:** Celulares da plateia não conseguem acessar o QR Code para o sorteio.             | Alta  | Crítico | Implementação da aba `LocalRafflePanel` com suporte a importação de CSV do Sympla, colagem manual e faixa numérica (1..N).           | O organizador muda para a aba Local em 2 cliques e realiza o sorteio com a lista de inscritos em menos de 1 minuto.         |
| **R02** | Técnico        | **Bloqueio de Autoplay da Web Audio API:** Navegadores modernos (Chrome, Safari) bloqueiam áudio sem interação prévia do usuário.  | Alta  | Médio   | Inicialização do `AudioContext` atrelada ao primeiro clique do organizador (ex: botão "Abrir Telão" ou "Testar Som").                | Botão discreto `🔊 Habilitar Áudio` no canto do telão caso o contexto permaneça suspenso (`state === 'suspended'`).         |
| **R03** | Visual / Telão | **Projetor Legado com Aspect Ratio Incompatível (4:3 ou 16:10):** Slides deformados ou cortados nas bordas do telão.               | Média | Alto    | Adoção do `CanvasScaler` com resolução virtual travada em **1600x900** e auto-scaling matemático via CSS transform.                  | O canvas preserva a proporção 16:9 perfeita e preenche as sobras do projetor com letterboxing neutro (`#09090B`).           |
| **R04** | Ergonômico     | **Avanço Acidental para Trás pelo Orador:** Em movimento no palco, o palestrante toca por engano no botão "Anterior".              | Média | Alto    | O botão "Próximo" ocupa 75% da tela inferior com altura de 80px; o botão "Anterior" é isolado no topo com confirmação háptica.       | O orador pode reverter instantaneamente clicando novamente no botão gigante de avanço.                                      |
| **R05** | Técnico        | **Queda Momentânea de Conexão WebSocket:** Desconexão do smartphone do orador enquanto caminha pelo auditório.                     | Alta  | Alto    | Fila de comandos locais no cliente; comutação para `BroadcastChannel` quando o orador opera a partir do próprio notebook.            | O telão preserva o slide atual em cache e executa a sincronização assim que o handshake do Socket.IO for restabelecido.     |
| **R06** | Segurança      | **Vazamento do Token de Host via QR Code:** Participante mal-intencionado escaneia o QR e assume o controle dos slides.            | Baixa | Crítico | Proibição de inclusão de tokens em URLs públicas; rotas canônicas `/session/:code` puramente informativas e token em auth restrita.  | O backend rejeita qualquer comando de transição emitido por sockets sem o papel explícito e validado de `role: 'host'`.     |
| **R07** | Performance    | **Saturação da Thread Principal por Reações da Plateia:** 200 pessoas clicando repetidamente no botão de aplausos.                 | Média | Alto    | Throttling de 300ms no cliente mobile; agrupamento de eventos no servidor e renderização via Canvas com `requestAnimationFrame`.     | Se o FPS cair abaixo de 30, o telão desativa temporariamente a animação de partículas e exibe apenas o contador numérico.   |
| **R08** | Técnico        | **Fechamento Acidental da Aba do Navegador pelo Organizador:** Perda da lista de participantes ou ganhadores já sorteados.         | Média | Crítico | Persistência síncrona de todo o estado do sorteio (lista, índice do slide, histórico de ganhadores) em `localStorage`.               | Ao reabrir o navegador e acessar a URL da sessão, o sistema restaura o estado exato da rodada anterior.                     |
| **R09** | Operacional    | **Plateia Escaneando QR Code Apontando para Localhost:** Celulares tentam abrir `http://localhost:3000` e recebem erro de conexão. | Média | Alto    | O componente `SessionQRCode` detecta a string `localhost`/`127.0.0.1` e exibe um banner de aviso amarelo instruindo a ligar o túnel. | O organizador aciona o Cloudflare Tunnel via Makefile (`make tunnel`) ou digita o IP da rede local na tela de configuração. |
| **R10** | Acessibilidade | **Cinetose por Animações em Participantes Sensíveis:** Desconforto visual provocado por confetes ou aceleração do ticker.          | Baixa | Médio   | Verificação mandatória de `prefers-reduced-motion` em todos os hooks de animação CSS e Canvas.                                       | As animações são substituídas por transições estáticas instantâneas e destaques de contorno sem movimento.                  |

---

## 3. Protocolo de Rollback por Camadas

Se durante a execução da migração alguma fase introduzir instabilidade severa ou quebra de contratos:

1. **Rollback de Componentes Visuais (`@meetstack/ui`):**
   - Os componentes antigos em `packages/ui` e `apps/web/src/components` são preservados em tags git e branches de isolamento até a aprovação final na Fase 11.
   - Cada fase é commitada com mensagens atômicas convencionais (`feat(ui): ...`, `fix(ui): ...`), permitindo `git revert` limpo sem afetar lógica de backend.
2. **Rollback de Rotas:**
   - O arquivo `App.tsx` mantém compatibilidade com as rotas legadas através de redirecionamentos transparentes (ex: `/presentation/:code` ➔ `/stage/:code`).
3. **Rollback de Infraestrutura:**
   - O Fastify, o schema Drizzle e os containers Docker não sofrem alterações destrutivas durante esta reformulação, garantindo que o backend permaneça 100% estável.
