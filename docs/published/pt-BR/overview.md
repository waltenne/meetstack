# Visão Geral do MeetStack

O **MeetStack (`v0.1.0`)** é uma plataforma _local-first_ e self-hosted de operação e interação para eventos ao vivo. Ele conecta **organizador**, **apresentador** e **participante** em tempo real, sincronizando o **telão** do palco com smartphones sem exigir instalação de aplicativo.

## Papéis e Telas

- **Organizador**: prepara apresentações, sorteios, quizzes, nuvens de palavras e corridas de mascotes no painel principal, gerencia módulos e configurações e gera os códigos das sessões.
- **Apresentador**: usa o **Controle remoto** (`/remote/:code`) no celular para avançar slides, ativar Laser/Holofote/Blackout, abrir enquetes, moderar **Perguntas ao vivo** e publicar **Links & Materiais**.
- **Participante (Plateia)**: acessa via QR Code local ou link (`/session/:code`, `/raffle/:code`, `/interactions/session/:code` ou `/racer/join`) para acompanhar slides, reagir, votar, enviar perguntas, responder quizzes, enviar palavras ou entrar em sorteios.
- **Telão**: exibido no projetor com alto contraste, tipografia legível à distância e pré-cache local de slides.

## Jornada de um Evento Real

1. **Preparação**: crie uma apresentação nativa ou Slidev, importe um **PDF/PPTX**, vincule **Google Apresentações** / **Canva** ou configure uma sessão de Quiz, Word Cloud, Sorteio ao vivo ou Mascot Racer.
2. **Abertura da sessão**: ao iniciar uma sessão ao vivo, o sistema gera um código de 6 caracteres e tokens de acesso.
3. **Compartilhamento**: o telão exibe o QR Code gerado localmente e o código da sala para entrada imediata pelo celular.
4. **Condução**: execute apresentações sincronizadas, Q&A, enquetes, quizzes com pódio 3D, nuvens de palavras moderadas, sorteios com CSPRNG ou corridas animadas de mascotes.
5. **Encerramento**: feche envios ou encerre a sessão pela tela de controle.

## Incluído na `v0.1.0`

| Capacidade                                | Status                       | Condições e Notas                                                     | Guia                                             |
| :---------------------------------------- | :--------------------------- | :-------------------------------------------------------------------- | :----------------------------------------------- |
| **Apresentações ao vivo**                 | Disponível                   | Nativo, Slidev, PDF/PPTX, embeds externos; pré-cache offline no telão | [Apresentações ao vivo](?doc=live-presentations) |
| **Perguntas ao vivo, Reações e Enquetes** | Disponível                   | Moderação manual ou automática; sincronização em tempo real Socket.IO | [Apresentações ao vivo](?doc=live-presentations) |
| **Sorteios ao vivo (Live Draw)**          | Disponível                   | Embaralhamento Fisher-Yates CSPRNG no servidor; 1 a 10 ganhadores     | [Sorteios ao vivo](?doc=live-raffle)             |
| **Live Quiz & Word Cloud**                | Disponível                   | Cronômetro autoritativo, ranking, pódio 3D, 4 visualizações de nuvem  | [Live Quiz & Word Cloud](?doc=live-interactions) |
| **Mascot Racer**                          | Disponível                   | Corridas Three.js, 6 temas, mascotes PNG/WebP customizados (5–500)    | [Mascot Racer](?doc=mascot-racer)                |
| **Core (Configurações, Módulos e i18n)**  | Disponível                   | Settings 2.0, Module Manager, Feature Flags, `pt-BR` e `en`           | [Arquitetura](?doc=architecture-overview)        |
| **CRM de Eventos**                        | Beta (Desativado por padrão) | Habilitável via Module Manager / Feature Flags                        | [CRM de Eventos](?doc=crm-guide)                 |
