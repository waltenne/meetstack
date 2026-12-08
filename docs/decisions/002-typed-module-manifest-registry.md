# ADR 002: Registro Explícito de Ferramentas via Manifestos Tipados (Build-Time)

## Status

Aceito (Accepted) — Novembro de 2026

## Contexto

O MeetStack deve permitir que novas ferramentas sejam adicionadas sem a necessidade de reescrever ou modificar profundamente o núcleo da aplicação. No entanto, soluções excessivamente dinâmicas (como download de plugins em runtime ou injeção arbitrária de código remoto) introduzem vetores graves de vulnerabilidade de segurança, instabilidade de tipos e complexidade operacional desnecessária para um MVP.

## Decisão

Implementamos um mecanismo de registro de ferramentas baseado em **manifestos tipados** (`ToolManifest`), declarados explicitamente em tempo de compilação (_build-time_) no `ModuleRegistry`:

1. Cada módulo exporta um objeto `manifest` em conformidade com o schema validado por Zod (`ToolManifestSchema`).
2. O `ModuleRegistry` valida a integridade do manifesto e rejeita qualquer colisão de identificador (`id`).
3. O catálogo web e os endpoints da API consomem os metadados do manifesto sem duplicar informações em bancos ou arquivos de configuração.

## Consequências

### Positivas

- Validação estrita de contratos em tempo de compilação e execução.
- Nenhuma complexidade de sandbox para plugins remotos.
- Adicionar uma nova ferramenta exige apenas implementar suas rotas e adicioná-la à lista do registry.
- Os manifestos servem como fonte única da verdade para capacidades, ícones, categorias e permissões.

### Negativas / Mitigações

- Para desativar ou adicionar um módulo, é necessário fazer um novo deploy/build da aplicação. Para o escopo do MeetStack como produto e open-source, isso é desejável e garante estabilidade total.
