# Benchmark antes e depois

Uma amostra local por revisão em máquina compartilhada. O par sem cache usa o mesmo comando, flags e nó físico. Havia atividade de navegador concorrente. A meta de 30–50% requer amostras hospedadas em condições comparáveis.

| Métrica                                   | Antes               | Depois                | Interpretação                                                                                       |
| ----------------------------------------- | ------------------- | --------------------- | --------------------------------------------------------------------------------------------------- |
| CI de PR                                  | Pendente            | Pendente              | Sem execução remota desta branch                                                                    |
| Vitest sem serviços e builds transitivos  | 41,32 s             | 42,40 s               | 2,6% mais lento, 0/20 hits nas duas medições                                                        |
| Integração com serviços                   | Sem par equivalente | 23,79 s               | Inclui provisionamento, migration e limpeza. 9/20 hits de build                                     |
| E2E                                       | A 418,61 s          | Ver campanha B abaixo | Concorrência e fixture diferentes                                                                   |
| SAST e DAST amplo                         | Pendente            | Pendente              | SCA local 0,84 s, sem alertas high/critical de produção                                             |
| Builds Docker previstos por PR completo   | 8                   | 4                     | API e Web em quality e security. Eliminados rebuilds de smoke e R2. Contagem estática de invocações |
| CPU Vitest user + system                  | 268,27 s            | 259,19 s              | Soma do tempo de CPU dos processos                                                                  |
| RSS máximo reportado por time             | 795.680 KiB         | 788.480 KiB           | Não é pico agregado do runner                                                                       |
| Execuções repetidas de orquestração no CI | 40                  | 0                     | 40 casos preservados na suíte principal                                                             |
| Intermitência                             | Indeterminada       | Indeterminada         | Sem repetição de mesma configuração suficiente para taxa                                            |
| Cobertura observada sem serviços          | 875/904             | 875/904               | Mesmos 29 condicionais. Com serviços, 899/904                                                       |

No teste de integração inicial houve timeout do Google Slides. Após isolar rede e DNS, os casos de Google Slides e Canva passaram. Na medição sem serviços duraram 183 e 251 ms antes, 133 e 210 ms depois. Não extrapolar para todo o CI.

Campanha B executada contra a pilha R1 com fixture Slidev: 130/131 casos aprovados (incluindo os 7 casos Slidev). A única falha ocorreu em `e2e/settings-iam-closure.spec.ts` por HTTP 429 (`RATE_LIMITED`) no login após execuções consecutivas contra o mesmo container R1. O spec foi ajustado para reutilizar a sessão administrativa via `ensureAdminSession` quando `E2E_EXTERNAL_SERVERS=1`, preservando o login do usuário secundário e sem alterar os limites da API; a repetição limpa depende da expiração da janela de rate limit ou de uma pilha descartável nova.

Para a próxima medição, comparar a mesma categoria de PR com runner, versão, fixture e estado de cache iguais. Registrar separadamente espera, tempo até todos os checks obrigatórios, CPU, RSS, tamanho dos artefatos e custo de transferência. Repetir a mesma configuração sem retries e contar casos que alternem entre sucesso e falha. Relatar mediana e dispersão.
