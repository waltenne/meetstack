# ADR 004: Persistência Desacoplada e Infraestrutura Externa Opcional

## Status

Aceito (Accepted) — Novembro de 2026

## Contexto

O MeetStack é projetado para operar com bancos de dados relacionais gerenciados (como PostgreSQL remoto com Drizzle ORM) e caches de estado efêmero e rate limiting (como Upstash Redis). No entanto, forçar o desenvolvedor ou o pipeline de testes a subir e manter instâncias ativas de Docker, PostgreSQL ou Redis para rodar testes básicos ou navegar no catálogo criaria atrito severo, fragilidade em ambientes de CI e dependências externas rígidas.

## Decisão

Adotamos o padrão **Ports & Adapters (Hexagonal)** para persistência e armazenamento efêmero:

1. **Contratos de Repositório Puros:**
   - O Core define a interface `SessionStore`.
   - O módulo de sorteio define `RaffleRepository`.
2. **Implementações Padrão In-Memory:**
   - Por padrão, a aplicação e os testes utilizam adaptadores _in-memory_ (`InMemorySessionStore`, `InMemoryRaffleRepository`).
   - A inicialização do backend e o catálogo frontend não falham na ausência de banco de dados ou Redis.
3. **Configuração Externa via Variáveis de Ambiente:**
   - Conexões com PostgreSQL (`DATABASE_URL`) e Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) são ativadas somente quando as variáveis estiverem presentes no ambiente (`.env`).
4. **Sem Dependência de Serviços Locais de Dados:**
   - Nenhuma ferramenta local é assumida como pré-requisito além de Node.js e pnpm.

## Consequências

### Positivas

- Instalação e execução instantâneas em qualquer máquina com um único comando (`pnpm install && pnpm dev`).
- Testes unitários e de integração 100% isolados, rápidos e sem estado residual.
- Implantação descomplicada em ambientes serverless ou containers efêmeros.

### Negativas / Mitigações

- Dados em memória são descartados ao reiniciar o processo do servidor em desenvolvimento local. Quando a retenção entre reinicializações for necessária, os adaptadores de banco remoto são ativados via `.env`.
