# 009. Live Raffle End-to-End Realtime & Cloudflare Tunnel Modes

## Contexto

A Fase 02 estabeleceu os schemas PostgreSQL com Drizzle ORM, o adapter Redis com isolamento por namespace, o resolver de URLs públicas e a infraestrutura básica Docker com Makefile. No entanto, o resolver exigia uma URL HTTPS pública mesmo quando `TUNNEL_MODE=off`, inviabilizando a execução puramente local em `localhost`. Além disso, o módulo Live Raffle necessitava da integração completa end-to-end (Organizador -> Telão -> Participante) com fonte de verdade transacional no PostgreSQL, sincronização realtime via Socket.IO, suspense diferido de 5 segundos e rate limiting com Redis.

## Decisões

### 1. Flexibilização e Validação Estrita do Tunnel Resolver (`PublicUrlResolver`)

- **Modo `off`:** Padrão operacional (`TUNNEL_MODE=off`). Inicia sem exigir nenhuma URL externa ou pública. As rotas locais e o catálogo continuam plenamente funcionais em `localhost`.
- **Modo `quick`:** Inicia o container Cloudflare Tunnel sem token, gerando dinamicamente um endpoint efêmero `https://*.trycloudflare.com` que é descoberto e exibido via `make tunnel-url`.
- **Modo `named`:** Requer `TUNNEL_TOKEN` configurado para túneis persistentes Cloudflare One.
- **Suporte a `LAN_URL`:** Permite especificar IP de rede local privada (RFC 1918: `10.x.x.x`, `172.16-31.x.x`, `192.168.x.x`) para testes mobile em rede local sem túnel.
- **Segurança de QR Code:** O método `qrCode(code)` rejeita estritamente `localhost` ou `127.0.0.1`, evitando gerar QR codes com URLs inacessíveis a aparelhos celulares externos.

### 2. Transacionalidade e Isolamento no PostgreSQL (`PostgresRaffleRepository`)

- Todas as mutações críticas (inscrições concorrentes, abertura/fechamento de inscrições e execução do sorteio) utilizam locks atômicos `SELECT ... FOR UPDATE` sobre a linha da sessão.
- A seleção de ganhadores utiliza o algoritmo Fisher-Yates com `crypto.randomInt` criptograficamente seguro.
- A gravação da rodada (`raffle_rounds`), dos vencedores (`raffle_round_winners`) e o fechamento das inscrições ocorrem na mesma transação atômica.
- Deduplicação de participantes por nome normalizado (NFKC, sem case-sensitivity) e telefone higienizado com HMAC-SHA256 específico da sessão.

### 3. Autenticação e Autorização do Organizador

- `hostToken` é gerado criptograficamente com 32 bytes de aleatoriedade (`randomBytes`), retornando uma string hexadecimal de 64 caracteres exclusivamente na resposta da criação da sessão.
- O PostgreSQL armazena apenas o hash SHA-256 do token em `raffle_sessions.host_token_hash`.
- A validação de ações administrativas (`/draw`, `/reveal`, `/registration`, `/admin`) utiliza `timingSafeEqual` contra o hash, prevenindo timing attacks.
- O `hostToken` jamais é exposto em QR Codes, URLs públicas, endpoints de participantes ou snapshots públicos.

### 4. Janela de Suspense e Revelação Diferida (Deferred Reveal)

- O sorteio é executado no banco com um delay fixo de 5 segundos (`revealAt = drawnAt + 5s`).
- O evento Socket.IO `raffle:countdown` emite apenas `{ roundNumber, revealAt, durationSeconds: 5 }` — os IDs dos vencedores não trafegam na rede durante o suspense.
- A revelação exige uma chamada explícita do organizador (`POST /api/raffle/:code/reveal`) após o decurso do tempo no relógio do banco de dados, disparando `raffle:winners` com o pódio oficial.

### 5. Frontend Reativo com Socket.IO e Fallback de Conectividade

- `HostPanel.tsx`: Gestão completa da sessão, geração de código de 6 caracteres, toggle de inscrições, seletor de ganhadores, botão de sorteio, timer de suspense e histórico de rodadas.
- `StagePanel.tsx`: Modo telão para projetor de alta resolução e contraste, código ampliado, aviso de modo local / QR Code dinâmico, mural flutuante de participantes em tempo real, suspense animado e pódio de celebração.
- `ParticipantView.tsx`: Entrada mobile responsiva para plateia (`/session/:code`), validação de formulário, persistência de ingresso no `localStorage`, acompanhamento ao vivo do sorteio e tela de vitória com troféu.

## Status

Aprovado e implementado na Fase 03.
