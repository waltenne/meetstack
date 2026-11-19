# Arquitetura de Sessões e Comunicação Realtime — MeetStack

## 1. Princípios de Tempo Real e Sessões

A experiência interativa em eventos de tecnologia exige sincronização bidirecional entre diferentes atores:

1. **Host / Palestrante / Organizador:** Dispara ações administrativas (avançar slides, iniciar sorteio, pausar sessão).
2. **Telão / Stage / Projetor:** Recebe atualizações e renderiza o estado público em grande formato para a plateia.
3. **Participantes (Mobile Web):** Plateia que interage via smartphone (envio de reações, respostas, cadastro em sorteios).

```mermaid
sequenceDiagram
    autonumber
    actor Host as Organizador / Speaker
    participant API as MeetStack API
    participant RT as Realtime Gateway
    actor Stage as Telão (Projetor)
    actor Audience as Smartphone (Plateia)

    Host->>API: POST /api/sessions { toolId: "live-raffle" }
    API-->>Host: 201 Created { sessionId: "uuid", publicCode: "MEET26" }

    Stage->>RT: connect() + joinRoom("session:uuid:screen")
    Audience->>API: GET /api/sessions/MEET26
    Audience->>RT: connect() + joinRoom("session:uuid")

    Audience->>RT: emit("raffle:join", { name: "Lucas" })
    RT-->>Stage: broadcast("raffle:participant_added", { name: "Lucas" })

    Host->>API: POST /api/sessions/uuid/draw (Autorização de Host)
    API->>RT: broadcast("raffle:countdown", { revealAt: "now + 5s" })
    RT-->>Stage: Inicia roleta de suspense (5s)
    RT-->>Audience: Notifica início do sorteio
    Note over Stage,Audience: Janela de revelação diferida (5s)
    RT-->>Stage: broadcast("raffle:winner", { name: "Lucas" })
    RT-->>Audience: broadcast("raffle:winner", { name: "Lucas" })
```

---

## 2. Modelo de Sessão (`Session`)

Cada sessão é identificada por:

- `id`: UUID v4 interno estável.
- `publicCode`: Código compartilhável de **6 caracteres alfanuméricos legíveis** (charset `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, excluindo caracteres visualmente ambíguos: `0`, `O`, `1`, `I`).
- `toolId`: Identificador da ferramenta proprietária da sessão (`live-presentations`, `live-raffle`).
- `status`: Estado atual do ciclo de vida (`pending`, `active`, `paused`, `finished`).
- `createdAt` e `expiresAt`: Gestão temporal automática para evitar sessões zumbis.
- `version`: Inteiro estritamente crescente para controle de concorrência e reconciliação.

> [!IMPORTANT]
> **Isolamento de Identidade:** Sessões de ferramentas diferentes **não compartilham** identidade ou participantes automaticamente. Um participante no sorteio não está implicitamente conectado à apresentação. A integração no futuro ocorrerá por composição de sessões no nível de Event Management.

---

## 3. Segregação de Canais e Salas (Rooms)

Para garantir privacidade e desempenho, as conexões são organizadas em salas:

| Sala                          | Finalidade                                      | Quem Escuta                         |
| ----------------------------- | ----------------------------------------------- | ----------------------------------- |
| `session:<sessionId>`         | Canal de difusão geral da sessão                | Todos (Host, Telão e Participantes) |
| `session:<sessionId>:screen`  | Eventos visuais direcionados ao projetor        | Somente o Telão                     |
| `session:<sessionId>:host`    | Métricas confidenciais, notas de rodapé, pacing | Somente o Host autenticado          |
| `session:<sessionId>:p:<pId>` | Notificação direta e individual de resultado    | Apenas o participante específico    |

---

## 4. O Envelope de Mensagens Versionado (`RealtimeEnvelope`)

Toda mensagem emitida nos canais de tempo real respeita o contrato padronizado:

```typescript
export interface RealtimeEnvelope {
  id: string; // UUID único da mensagem (para desduplicação)
  sessionId: string; // UUID da sessão
  toolId: string; // Ferramenta emissora
  event: string; // Nome do evento (ex: "slide:changed", "raffle:winner")
  payload: unknown; // Conteúdo validado por Zod
  timestamp: number; // Epoch Unix em milissegundos
  version: number; // Versão do estado da sessão
  producerRole: SessionRole; // Papel de quem originou ("host" | "participant" | "screen")
}
```

---

## 5. Regras de Segurança e Resiliência

1. **Conexão ao WebSocket NÃO confere autorização:**
   - O fato de um cliente abrir um socket e entrar na sala da sessão não o autoriza a disparar comandos administrativos (como avançar slides do telão ou rodar o sorteio).
   - Comandos com efeito de escrita passam por autorização estrita no backend via token de host antes de serem retransmitidos pelo gateway realtime.

2. **Mitigação de Tempestade de Conexões (Burst Batching):**
   - Eventos de alta frequência originados da plateia (ex: palmas ou reações de emoji no telão) são agregados no backend em lotes (_burst batches_) a cada 250ms antes de serem despachados ao projetor, evitando travamento por sobrecarga de renderização no telão.

3. **Reconexão e Reconciliação:**
   - Ao reconectar após oscilação de rede, o cliente envia seu último `version` conhecido. O servidor responde com um snapshot (`system:snapshot`) trazendo o estado consolidado mais recente.
