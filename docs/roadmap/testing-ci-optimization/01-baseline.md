# Baseline de 24/12/2026

Árvore isolada de origin/main em `ce5cbb7`. Linux, 12 CPUs lógicas, 31 GiB de RAM, 132 GiB livres, Node 24.15.0, pnpm 10.34.9 e Turbo 2.11.16. O runner do GitHub usa Node 26. Instalação com lockfile congelado. A primeira execução de `pnpm test` reutilizou 17/20 tarefas de outra árvore. Seus 14,69 s não entram na comparação.

Para repetir a medição em cada revisão, use um diretório temporário novo e não defina conexões de integração. Os relatórios são locais e não devem ser publicados.

```bash
cache=$(mktemp -d)
/usr/bin/time -f '%e %U %S %M %x' pnpm exec turbo run test --force --cache-dir="$cache" -- --reporter=json --outputFile=.turbo/inventory.json
pnpm exec playwright test --list
```

O Vitest executou 11 workspaces, 98 arquivos, 875 aprovações e 29 skips. Os maiores tempos individuais foram 2.100 ms para 300 participantes Mascot Racer, 1.386 ms para preparação de metadados de release, 1.059 ms para autorização de storage e 1.022 ms para validação de UID de backup. O build inicial levou 39,23 s com 9/11 tarefas em cache. O cache isolado do teste ocupou 1,4 MiB.

O preview sem bootstrap abriu a configuração inicial em testes que esperavam a home. Interrompido após falhas. A campanha A usou Web 3100 e API 3102 da pilha de validação existente, um worker e zero retries. Em 418,61 s passou 124 casos. Sete casos Slidev precisavam da fixture. Os casos mais demorados foram o ready check do Racer (53,30 s), a corrida com integração real (34,15 s) e a simulação integrada (26,76 s).

No fluxo anterior, discovery precedia quality e depois smoke e R2 em paralelo. Documentação, segurança, título e preview tinham caminhos próprios. Sem uma execução hospedada da revisão não é possível identificar o ramo mais lento ou medir filas, CPU, disco e caches dos runners.
