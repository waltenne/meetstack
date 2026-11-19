# Guia de Contribuição — MeetStack

Agradecemos o interesse em contribuir com o **MeetStack**, o Event Operating System (Event OS).

---

## 1. Padrões de Código

- **Linguagem:** TypeScript estrito (`strict: true`) em todos os pacotes.
- **Estilo:** Prettier e ESLint (v10).
- **Componentes:** React com acessibilidade (Radix UI / Tailwind). Suporte a leitor de telas, teclado e `prefers-reduced-motion`.
- **Idioma:** Interfaces de usuário e mensagens padrão em Português do Brasil (PT-BR), preparadas para futura internacionalização (i18n). Código-fonte (variáveis, métodos, classes) em inglês.

---

## 2. Fluxo de Trabalho (Git Workflow)

1. **Crie uma branch descritiva a partir de `main`:**

   ```bash
   git checkout -b feat/nome-da-ferramenta
   # ou
   git checkout -b fix/descricao-do-ajuste
   ```

2. **Desenvolva e execute os testes locais:**

   ```bash
   pnpm test
   pnpm test:e2e
   pnpm check:all
   ```

3. **Formate e faça commit seguindo o padrão Conventional Commits:**

   ```bash
   git commit -m "feat(raffle): implement atomic lock for concurrent draws"
   ```

4. **Abra um Pull Request (PR) com a descrição das alterações e evidências de testes.**

---

## 3. Adicionando Novos Módulos

Antes de submeter uma nova ferramenta:

1. Verifique se o módulo não introduz dependências circulares.
2. Certifique-se de que o manifesto segue estritamente o schema `ToolManifestSchema`.
3. Garanta que o módulo possui testes unitários em `modules/<tool-id>/test/`.
4. Documente as capacidades declaradas e requisitos de runtime.
