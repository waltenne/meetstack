# ADR 003: Protocolo de Sessão e Canais Realtime com Código Alfanumérico Seguro

## Status

Aceito (Accepted) — Novembro de 2026

## Contexto

Diferentes ferramentas interativas (apresentações, sorteios, quizzes) exigem a criação de sessões temporárias com participação simultânea de hosts, telões e celulares da plateia. Era necessário definir:

1. Como os participantes encontram e entram em uma sessão sem atritos (sem exigir login prévio ou URLs complexas).
2. Como garantir que sessões de ferramentas distintas não misturem dados de participantes prematuramente.
3. Como estruturar a mensageria de tempo real com segurança e versionamento de estado.

## Decisão

1. **Identificadores Duplos de Sessão:**
   - `id`: UUID v4 interno estável para integridade relacional e banco de dados.
   - `publicCode`: Código compartilhável de 6 caracteres gerado criptograficamente com `node:crypto.randomInt` a partir do charset `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Caracteres ambíguos (`0`, `O`, `1`, `I`) foram intencionalmente excluídos para evitar erros de digitação pelo público.
2. **Segregação de Papéis e Salas:**
   - Abertura de salas específicas (`session:<id>`, `session:<id>:screen`, `session:<id>:host`).
   - Conexão ao WebSocket **não** concede autorização para ações administrativas (as ações de escrita passam por validação no backend).
3. **Envelope Versionado:**
   - Toda mensagem transita encapsulada em `RealtimeEnvelope` contendo `version`, `timestamp` e `producerRole`.

## Consequências

### Positivas

- Entrada ultrarrápida da plateia via smartphone digitando apenas 6 caracteres legíveis ou escaneando QR Code.
- Prevenção contra vazamento de notas do palestrante ou dados administrativos em salas públicas.
- Reconciliação simples de estado via versão incremental após quedas de conexão.

### Negativas / Mitigações

- Espaço de códigos de 6 caracteres possui ~1.07 bilhão de permutações. Para evitar colisões, o `SessionService` inclui retry loop com fallback e checagem de TTL para expirar sessões antigas.
