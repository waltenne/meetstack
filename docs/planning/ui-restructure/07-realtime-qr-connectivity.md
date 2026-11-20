# 07 — Arquitetura de Conectividade em Tempo Real, Resiliência e Resolução de QR Code

## 1. Topologia de Conexão em Tempo Real (Socket.IO)

O MeetStack Event OS opera com comunicação bidirecional de altíssima frequência e baixa latência via **Socket.IO**. Para garantir integridade operacional e isolamento estrito de domínios, a arquitetura divide as ferramentas em namespaces dedicados:

```
[ Cliente Web / Navegador ]
         │
         ├── io('/'): Namespace do Live Raffle (sorteios, tickets, roleta)
         │
         └── io('/presentations'): Namespace do Live Presentations (slides, comandos, reações, laser)
```

---

## 2. Handshake de Conexão, Autenticação e Segurança de Credenciais

A auditoria de segurança (ADR 015 e P09) definiu que **nenhum token de controle (`hostToken`) pode ser trafegado na URL, em strings de consulta (`?token=`) ou embutido em códigos QR públicos**.

### 2.1. Handshake Seguro de Socket.IO

A autenticação e autorização ocorrem estritamente na carga útil (`auth`) do handshake inicial do Socket.IO:

```typescript
// Exemplo de conexão do orador no RemoteLayout
import { io } from "socket.io-client";

const socket = io("/presentations", {
  transports: ["websocket", "polling"],
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  auth: {
    code: sessionCode, // Código da sessão (ex: "ABC-123")
    role: "host", // Papel: 'host' | 'stage' | 'audience'
    hostToken: storedToken, // Recuperado exclusivamente do localStorage ou entrada manual
  },
});
```

### 2.2. Separação de Salas (Rooms) e Difusão de Estado

No backend (Fastify + Socket.IO), cada sessão cria três salas isoladas:

1. `session:${code}:host`: Recebe telemetria de latência, número de participantes conectados e perguntas de Q&A.
2. `session:${code}:stage`: Recebe comandos de transição de slides, batched reactions e coordenadas do laser.
3. `session:${code}:audience`: Recebe notificações de mudança de slide e estado geral da apresentação.

---

## 3. Máquina de Estados de Conexão no Frontend

Para evitar incertezas operacionais no palco, o cliente implementa uma máquina de estados finitos exposta pelo hook `useConnectionStatus()`:

```mermaid
stateDiagram-v2
    [*] --> Connecting: Inicialização
    Connecting --> Connected: Handshake Sucesso
    Connected --> Reconnecting: Perda de Ping / Timeout
    Reconnecting --> Connected: Conexão Restabelecida (Sync)
    Reconnecting --> Offline: Tentativas Falharam / Rede Inativa
    Offline --> Connecting: Gatilho Manual / Online Event
```

### 3.1. Tratamento Visual de Estados com `StatusBadge`

- **Connected (Verde Pulsante):** Conexão estável com latência de ida e volta (RTT) exibida em ms ao passar o mouse.
- **Reconnecting (Amarelo Piscante):** O sistema exibe um banner discreto no topo: _"Reconectando à sessão... Tentativa X"_, mantendo o slide atual e o estado do sorteio congelados na tela sem travar a interface.
- **Offline (Vermelho):** O sistema entra em modo de contingência local:
  - No telão: Continua renderizando a partir do snapshot local em memória (`localStorage`).
  - No controle: Se estiver no mesmo laptop, comuta automaticamente para o `BroadcastChannel` nativo.

---

## 4. Resolução de URLs Públicas e Geração Segura de QR Code (`PublicUrlResolver`)

Um dos maiores desafios em eventos presenciais é disponibilizar um endereço acessível para smartphones na plateia quando o servidor está rodando na máquina do organizador:

```
[ Servidor MeetStack (Laptop do Organizador) ]
                       │
       ┌───────────────┴───────────────┐
       ▼                               ▼
[ Cloudflare Tunnel Ativo ]     [ Rede Wi-Fi Local (LAN) ]
       │                               │
       ▼                               ▼
https://meetstack.meuevento.com   http://192.168.1.150:3000
 (Acessível via 4G/5G)           (Acessível no mesmo Wi-Fi)
```

### 4.1. Hierarquia de Resolução do `PublicUrlResolver`

O componente `SessionQRCode` resolve o destino canônico seguindo a ordem de prioridade:

1. **URL de Túnel Cloudflare (Se ativo):** Fornece um domínio público HTTPS com certificado TLS válido (ex: `https://meetstack.meuevento.com/session/XYZ`).
2. **IP da Interface de Rede Local (LAN):** Caso o túnel esteja desligado mas o laptop esteja conectado ao roteador do evento (ex: `http://192.168.1.150:3000/session/XYZ`).
3. **Localhost / Loopback (`http://localhost:3000`):**
   - **Gatilho de Alerta Visual:** Se a URL resolvida for `localhost`, o componente renderiza automaticamente um alerta em destaque com ícone de advertência:
     > ⚠️ **Atenção:** O endereço atual aponta para `localhost`. Participantes em celulares na plateia não conseguirão acessar. Ative o Cloudflare Tunnel (`make tunnel`) ou utilize o endereço IP da rede local.

### 4.2. Garantia de Anonimato e Segurança no QR Code

- **Rotas Canônicas de QR Code:**
  - Apresentações: `/session/:code` (destinado à plateia, somente permissões de visualização e reação).
  - Sorteios: `/raffle/join/:code` (destinado a participantes, somente permissões de inscrição).
- **Proibição Absoluta:** O QR Code nunca direciona para `/remote` ou `/stage` e nunca contém parâmetros de autenticação como `token=xyz`.
