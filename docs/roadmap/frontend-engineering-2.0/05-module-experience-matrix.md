# 05 — Module Experience Matrix

> Escala de maturidade: **1** (inicial) → **5** (produção consolidada). Avaliação baseada em inspeção estática do código, build, testes existentes e screenshots laboratoriais (`vite preview` sem API backend).

| Módulo                  | Organizador | Apresentador | Stage | Audience | Mobile | Responsividade | Consistência Visual | Acessibilidade | Performance | Resiliência | Testabilidade | Maturidade |
| :---------------------- | :---------: | :----------: | :---: | :------: | :----: | :------------: | :-----------------: | :------------: | :---------: | :---------: | :-----------: | :--------: |
| **Live Presentations**  |      4      |      4       |   4   |    4     |   3    |       4        |          4          |       3        |      3      |      2      |       4       |  **3.5**   |
| **Live Quiz**           |      4      |      4       |   4   |    4     |   4    |       4        |          4          |       3        |      3      |      4      |       4       |  **3.8**   |
| **Word Cloud**          |      4      |      3       |   3   |    4     |   4    |       4        |          3          |       2        |      4      |      3      |       3       |  **3.3**   |
| **Live Draw (Raffle)**  |      4      |      4       |   4   |    4     |   4    |       4        |          4          |       3        |      4      |      4      |       4       |  **3.9**   |
| **Mascot Racer**        |      3      |      3       |   4   |    3     |   3    |       3        |          3          |       2        |      2      |      2      |       2       |  **2.7**   |
| **Settings**            |      4      |     N/A      |  N/A  |   N/A    |   3    |       3        |          4          |       2        |      3      |      3      |       3       |  **3.2**   |
| **Module Manager**      |      4      |     N/A      |  N/A  |   N/A    |   3    |       3        |          4          |       3        |      3      |      3      |       3       |  **3.3**   |
| **IAM (Users & Roles)** |      4      |     N/A      |  N/A  |   N/A    |   3    |       3        |          4          |       3        |      3      |      3      |       3       |  **3.3**   |

## Principais Gaps por Módulo

- **Live Presentations:** `RemoteControlView.tsx` (2.250 LOC), `StageView.tsx` (1.997 LOC), `AudienceView.tsx` (1.926 LOC). Risco **High/P1** de projeção cruzada por fallback global de deck + `hostToken` na URL.
- **Live Quiz:** Boa arquitetura funcional e `PodiumErrorBoundary`, porém `QuizBuilder` (2.074 LOC) e `QuizControlRoom` (1.605 LOC) dificultam manutenção.
- **Word Cloud:** Rota `/word-cloud` renderizou sem `<h1>` no baseline offline.
- **Live Draw (Raffle):** Fluxo mais maduro, mas `SorteioScreens.tsx` concentra 2.080 LOC.
- **Mascot Racer:** Menor maturidade técnica relativa — polling sobreposto (`MascotRacerStageView.tsx`, `MascotRacerParticipantView.tsx`), clocks de 500ms no topo da árvore, descarte de texturas Three.js incompleto e teste E2E 3D permissivo.
- **Settings / Module Manager / IAM:** Concentração de LOC em `UsersAdminPanel.tsx` (1.639 LOC), `SettingsAdminPanels.tsx` (1.462 LOC) e `ModuleConfigSheet.tsx` (1.035 LOC); `/settings` sem `<h1>` no estado offline.
