# Responsabilidades

| Nível      | Responsabilidade e isolamento                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Unidade    | Regras, validações e máquinas de estado em modules e Core. Sem Docker, navegador ou rede externa.                                        |
| Contrato   | Zod, eventos e envelopes em contracts e realtime. Integração verifica o efeito persistido ou a entrega.                                  |
| Componente | Renderização React e semântica em UI. Reservar layout e dispositivos para navegador.                                                     |
| Integração | Fastify inject e Socket.IO, repositórios e transações. Usar bootstrap de apps/api/test/helpers e serviços descartáveis.                  |
| E2E        | Reutilizar e2e/helpers para sessões, cleanup e fixtures. Manter contextos distintos de administrador, organizador, palco e participante. |

`pnpm test` continua reunindo níveis. Sem infraestrutura, Core deixa 20 casos condicionais, API seis e conversor três. PostgreSQL, Redis e RustFS habilitam 24 deles. Os cinco restantes são TLS verificado (dois) e conversão de documentos (três). Executar migrations no banco de teste com `pnpm --filter @meetstack/core db:migrate` antes de `make test-integration`. Nunca apontar para produção.

R1 valida infraestrutura e bootstrap. R2 executa Playwright na pilha isolada. R3 envolve segurança, R4 recuperação e persistência, R5 resiliência e R6 homologação. Ver [histórico das campanhas](../../releases/README.md). Preservar storage-smoke, backup, backup-verify, restore-test e restore para os exercícios operacionais. R5 inclui lifecycle, realtime, local-first, rede/TLS, persistência, falhas e soak de 120 min. Usar ambiente específico R5. Os testes offline do benchmark Python validam o registro e diretórios, sem aferir capacidade. Upgrade, recuperação, rollback e soak não foram homologados nesta revisão.
