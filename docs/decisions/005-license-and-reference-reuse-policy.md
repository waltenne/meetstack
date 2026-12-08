# ADR 005: Política de Licenciamento e Reutilização de Referências Técnicas

## Status

Aceito (Accepted) — Novembro de 2026

## Contexto

O MeetStack toma como referências de requisitos funcionais e experiência do usuário dois projetos anteriores:

1. **Talk in Loop** (`talkinloop`): Plataforma de apresentações interativas de Danilo Dorgam (Code in Loop), licenciada sob **GNU AGPLv3** (com exceção apenas para o conteúdo específico de palestras em `deck/talks/`).
2. **Sorteios PorteraTech** (`porteratechsite`): Código proprietário e privado de sorteios ao vivo da comunidade PorteraTech.

O projeto MeetStack deve ter identidade visual, arquitetura, código, documentação e organização próprios, sendo licenciado sob a licença permissiva **MIT**.

## Decisão

Adotamos uma abordagem estrita de **Clean Room Design (Desenvolvimento Limpo)**:

1. **Zero Cópia de Código:** Nenhum arquivo, trecho de código, CSS ou componente das referências foi copiado ou transposto diretamente para o MeetStack.
2. **Uso Exclusivo de Requisitos e Lições Aprendidas:**
   - De Talk in Loop: Adotamos os conceitos funcionais (separação estrita entre motor de telão e controle remoto móvel, teleprompter com notas de rodapé, cálculo de desvio de pacing, e necessidade de funcionamento do telão offline).
   - De PorteraTech: Adotamos a dinâmica de sorteio (código de 6 caracteres, Fisher-Yates com `crypto.randomInt` no backend, janela de revelação diferida de 5 segundos para sincronia com suspense no telão e bloqueio de concorrência).
3. **Reimplementação em Nova Stack:**
   - Enquanto o Talk in Loop original combinava Next.js estático com um processo Node puro avulso e túneis Cloudflare acoplados, o MeetStack foi estruturado do zero como um monorepo moderno baseado em Fastify + React Vite + TypeScript strict + Zod.

## Consequências

### Positivas

- Conformidade jurídica absoluta com as licenças de código aberto e termos de projetos proprietários.
- Liberdade para distribuir o MeetStack sob a licença MIT, permitindo adoção ampla por comunidades e empresas.
- Código limpo, moderno, totalmente tipado e sem débitos técnicos herdados.

### Negativas / Mitigações

- Exigiu reimplementação completa de toda a lógica, testes e componentes do zero. Isso foi planejado e executado integralmente na Fase 0.
