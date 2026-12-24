# Validação de Segurança e DAST (OWASP ZAP)

Fase 2B — consolidação de SAST, SCA, Secret Scanning, Container Security, SBOM e DAST em `.github/workflows/security.yml`.

## Camadas homologadas

| Camada                 | Ferramenta                                           | Gatilho                                               | Critério de bloqueio                                                                                   |
| ---------------------- | ---------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **SAST**               | CodeQL (`javascript-typescript`)                     | PR, push `main`, schedule                             | Alertas de segurança reportados via SARIF                                                              |
| **Secret Scanning**    | Gitleaks v3                                          | Todos os eventos (inclusive docs-only)                | Qualquer segredo detectado bloqueia                                                                    |
| **SCA**                | `pnpm audit --prod --audit-level=high`               | PR, push `main`, schedule                             | Vulnerabilidades `high` ou `critical` em dependências de produção                                      |
| **Container Security** | Trivy (`apps/api/Dockerfile`, `apps/web/Dockerfile`) | PR, push `main`, schedule                             | `CRITICAL` ou `HIGH` com correção disponível (`ignore-unfixed: true`, `exit-code: 1`)                  |
| **SBOM**               | Trivy CycloneDX (`sbom-api.json`, `sbom-web.json`)   | PR, push `main`, schedule                             | Falha na geração ou ausência do artefato bloqueia                                                      |
| **DAST Passivo**       | OWASP ZAP Baseline (`zap-baseline.py`)               | PR, push `main`, schedule                             | Falhas críticas/erro de execução contra pilha descartável (`127.0.0.1:3000` e `127.0.0.1:3002/health`) |
| **DAST Ativo**         | OWASP ZAP Full Scan (`zap-full-scan.py`)             | `schedule` e `workflow_dispatch` (`force_full: true`) | Executado exclusivamente contra pilha descartável local; nunca contra produção ou dados reais          |

## Controles preservados

- CSRF, CORS, CSP, rate limiting, isolamento de sessões, segurança Slidev e proteção de storage permanecem ativos durante todos os testes e varreduras.
- Nenhuma exceção permanente foi adicionada; falsos positivos devem ser documentados com justificativa técnica e data de validade em revisão de segurança.
