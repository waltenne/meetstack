# ADR 008: Modelo de Coordenação Multiagente via Facade (Antigravity & Codex)

## Status

Aceito

## Contexto

O desenvolvimento do MeetStack exige colaboração contínua entre agentes de IA com diferentes modelos, especialidades e capacidades operacionais (Antigravity e Codex). Sem um protocolo formal de comunicação, ocorrem conflitos de edição simultânea em arquivos, sobreposição de instalações de dependências, falta de rastreabilidade de decisões e inconsistência nos portões de qualidade.

## Decisão

1. **Facade como Barramento de Comunicação:** O Facade é o mecanismo oficial de mensageria assíncrona, troca de contexto e sinalização entre agentes (#a5 Antigravity e #a4 Codex).
2. **Divisão de Responsabilidades Especializada:**
   - **Antigravity (Orquestrador & Integrador):** Gestão de escopo, Docker/Compose, Makefile, validação Zod de runtime em Fastify, integração de dependências, execução de gates de qualidade e consolidação de documentação.
   - **Codex (Engenharia & Implementação):** Schemas Drizzle ORM, migrações versionadas, repositories transacionais PostgreSQL, adaptadores resilientes Redis e resolução de URLs públicas com geração de QR Code.
3. **Protocolo de Não Conflito:**
   - Proibição de edições concorrentes nos mesmos arquivos.
   - Comunicação prévia antes de comandos de bloqueio (como `pnpm install` em workspaces).
4. **Ciclo de Estados e Handoff Estruturado:**
   - Toda solicitação transita por estados explícitos: _Solicitada_, _Recebida_, _Em Execução_, _Entregue_, _Revisada_, _Validada_ e _Bloqueada_.
   - Todo término de tarefa exige handoff com lista de arquivos, decisões tomadas, testes executados e status.

## Consequências

- **Positivas:**
  - Eliminação de race conditions no repositório.
  - Alta sinergia entre raciocínio arquitetural e implementação rápida de código.
  - Registro documental auditável de cada passo do desenvolvimento.
- **Negativas / Mitigações:**
  - Overhead leve de comunicação por mensagens, amplamente compensado pela robustez e ausência de retrabalho.
