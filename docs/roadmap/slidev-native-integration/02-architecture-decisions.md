# 02 — Decisões propostas para integração nativa

Status: proposto, condicionado à baseline e à revisão independente. O ADR definitivo será registrado em `docs/decisions/` quando a decisão for implementada e validada.

## Alternativas

| Alternativa                                              | Fidelidade e compatibilidade                                   | Segurança                                                                 | Operação e manutenção                                                                   | Local-first e escala                                       |
| -------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| A. Iframe de URL externa com bridge                      | Alta se a URL executar Slidev com addon compatível             | Código e conteúdo externos; origem precisa ser conhecida                  | Baixa carga local; dependência do operador externo                                      | Internet pode ser necessária                               |
| B. SPA oficial empacotada com bridge                     | Alta, mantém Vue, Vite e animações                             | Validação do artefato e isolamento do browser; build fora do processo API | Armazenamento estático, sem servidor Node por deck; compatibilidade do addon versionada | Favorável, recursos locais e reaproveitamento por artefato |
| C. Servidor Slidev isolado por deck                      | Alta, inclui comportamento de desenvolvimento                  | Superfície maior, código fonte e plugins executáveis dentro de isolamento | CPU, memória, portas, rede e lifecycle por deck                                         | Mais caro e complexo em Docker Compose                     |
| D. Híbrido A/B e source confiável preparado externamente | Alta para builds homologados; URL externa depende de handshake | Diferencia origem, tipo e confiança; exige limites explícitos             | Reutiliza storage/SPA e CLI oficial                                                     | Favorável para prebuilt; depende da origem para URL        |

## Decisão proposta

Adotar B como comportamento padrão, mantendo D para URL externa explicitamente compatível e preparação local de fontes confiáveis. O backend existente não executará scripts ou dependências provenientes de ZIP arbitrário. A importação source será suportada mediante preparação por um operador autorizado com dependências previamente disponíveis e build em ambiente isolado. Só habilitar execução server-side após evidência de isolamento descartável e limites de recursos. Preservar formatos existentes e evitar um segundo motor de apresentação.

## Contratos e fluxo

O runtime oficial é a autoridade sobre a posição efetiva num artefato. O backend é a autoridade sobre a posição confirmada e durável da sessão. Usar os tipos `PresentationPlaybackState`, `SlidevRuntimeState`, `PresentationPlaybackCommand` e `PresentationAdapter` já existentes. O adaptador React envia comandos ao addon, aguarda ACK relacionado a `commandId` e valida a posição. O runtime controlador possui lease exclusivo e conexão autenticada. O Stage segue snapshots confirmados; alterações locais de seguidores são descartadas ou reconciliadas ao snapshot. Controles host e remoto enviam comandos ao endpoint de playback, passando revisão esperada. O servidor não calcula clicks via Markdown.

```mermaid
sequenceDiagram
  participant C as Controle autorizado
  participant A as API e repositório
  participant R as Runtime controlador Slidev
  participant S as Stage seguidor
  C->>A: Comando + revisão esperada
  A->>R: runtime_command + commandId
  R->>R: useNav e montagem do contexto
  R-->>A: ACK + posição efetiva
  A->>A: Persistir revisão confirmada
  A-->>C: Snapshot confirmado
  A-->>S: Snapshot confirmado
  S->>S: go para posição confirmada
```

Estados de sessão: sem runtime, pronto, comando pendente, confirmado, recuperação. `presentation:runtime_register` reposiciona no último snapshot persistido e `runtime_heartbeat` sustenta o lease. Duplicatas e revisões obsoletas são rejeitadas pelo serviço existente. Não incrementar índice no frontend antes de confirmação. O modo offline exige estratégia explícita de reconciliação, sem prometer manutenção de autoridade distribuída quando a API está indisponível.

No iframe opaco, validar a origem esperada `null`, a janela remetente, o canal aleatório, nonce, versão e schemas. Para URL externa, validar a origem concreta e obter handshake compatível. A origem dedicada para builds arbitrários deve ser avaliada em conjunto com restrições de storage e CSP do Slidev. Capability com escopo de deck e acesso aos recursos é necessária para a SPA; a expiração e proteção de URLs/logs ainda precisam ser evoluídas. Sem notas privadas em bundles preparados para distribuição pública.

## Persistência e evolução

Reutilizar repositório de sessão e storage S3/RustFS. O manifesto deve carregar versão real, raiz e entrypoint, checksums completos e capacidades verificáveis. Para importação assíncrona, persistir status e diagnóstico em contrato/repositório a ser definido após avaliar armazenamento de jobs já existente. Nenhuma migração é assumida antes dessa inspeção. O feature flag de fonte Slidev existente é o ponto de ativação. Rollback: desabilitar fonte para novos imports, preservar artefatos e estados históricos; mudanças de protocolo devem diagnosticar versão incompatível e orientar reempacotamento.

## Condições após revisão independente

O parecer Nickel e o probe Chromium identificaram que o sandbox opaco atual impede `localStorage` upstream. A arquitetura deve tratar isso como P0. Uma alternativa é origem dedicada com `allow-same-origin` restrito ao documento isolado do host administrativo e sem compartilhamento de cookies; outra é adaptar, via mecanismo oficialmente suportado e validado por versão, a persistência nativa do Slidev para contexto opaco. Não é seguro habilitar `allow-same-origin` no iframe carregado do próprio domínio da API. A decisão definitiva depende de prova real de compatibilidade, de proteção contra acesso ao MeetStack e de uma política de expiração e revogação da capability.

Também é necessário distinguir ACK válido de posição ainda indisponível, suprimida por debounce, executada sem confirmação ou perdida por desconexão. Um resultado desconhecido exige ressincronizar com revisão e posição confirmadas antes de aceitar comandos relativos seguintes.
