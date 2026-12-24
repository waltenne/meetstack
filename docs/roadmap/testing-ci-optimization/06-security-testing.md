# Segurança

| Controle   | Execução                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SAST       | CodeQL JS/TS. Semgrep não foi adicionado sem regras complementares avaliadas.                                                                                                              |
| SCA        | pnpm audit de produção em high e critical, inventário CycloneDX por imagem via Trivy.                                                                                                      |
| Segredos   | Gitleaks em histórico completo, inclusive documentação.                                                                                                                                    |
| Containers | Trivy e SARIF com a política de severidade existente. SBOM com retenção de 14 dias.                                                                                                        |
| HTTP       | Check passivo de readiness, nosniff e CSP na API e proxy loopback sem redirecionamentos. Core IAM real exercita bootstrap, login, logout, isolamento, autorização, CSRF e origem proibida. |

A verificação HTTP é limitada a contratos conhecidos. ZAP não foi habilitado. Varredura ampla, autenticação do scanner, segregação dos dados e regras de descoberta ainda exigem validação em ambiente descartável autorizado. Nunca testar produção ou dados reais. Não exportar traces, cookies, credenciais, storage state ou respostas brutas.

A migração de testes e o scan local de dependências não certificam imagens. CodeQL, Trivy, SBOM e Gitleaks permanecem pendentes no GitHub.
