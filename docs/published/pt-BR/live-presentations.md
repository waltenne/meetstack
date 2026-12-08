# Apresentações ao vivo

**Status:** Disponível

## O que faz

O módulo **Apresentações ao vivo** permite conduzir palestras com sincronização em tempo real entre três telas independentes:

- **Telão (`/stage/:code`)**: exibição em tela cheia para projetor, com pré-cache local de slides para resiliência caso o Wi-Fi oscile.
- **Controle remoto (`/remote/:code`)**: controle pelo celular ou navegador do apresentador com avanço de slides, apontador Laser, Holofote, Blackout, Enquetes, Perguntas ao vivo, Links & Materiais e notas privadas.
- **Plateia (`/session/:code`)**: acesso via QR Code ou link compartilhado para acompanhar slides (com modo tela cheia), enviar reações, votar em enquetes, enviar perguntas e acessar links compartilhados.

## Pré-requisitos

- Sessão ativa iniciada pelo organizador em **Apresentações ao vivo**.
- Para **importação de PDF/PPTX**, o serviço `api` deve estar rodando com suporte a conversão de documentos.
- Para **Google Apresentações / Canva**, é necessário que o link seja público ou incorporável.

## Como usar

1. **Preparar apresentação**: Crie uma apresentação nativa, importe um arquivo **PDF/PPTX** ou vincule um link externo (**Google Apresentações** ou **Canva**).
2. **Iniciar sessão ao vivo**: Clique em **Iniciar Sessão ao Vivo** para gerar o código de 6 caracteres e os tokens de acesso.
3. **Abrir o Telão**: Acesse `/stage/:code` no computador conectado ao projetor.
4. **Controlar pelo celular**: Acesse `/remote/:code?token=...` no smartphone para controlar slides, Laser, Holofote, Enquetes, **Perguntas ao vivo** e **Links & Materiais**.
5. **Interação da plateia**: Os participantes escaneiam o QR Code para acessar `/session/:code`.

## Limitações

- **Apresentações externas (Google Apresentações / Canva)**: o avanço de slides é controlado diretamente no player incorporado no telão; o controle remoto atua sobre Laser, Holofote, Enquetes, Perguntas e Links.
- **Modo offline**: funciona para apresentações nativas e PDF/PPTX já pré-carregados no navegador do telão; interações em tempo real (perguntas, enquetes, reações) dependem de conexão com a API.

## Solução de problemas

- **Telão não atualiza**: verifique se o código da sessão na URL corresponde à sessão ativa e se o indicador de conexão está verde.
- **Erro ao importar arquivo**: confirme se o arquivo é `.pdf` ou `.pptx` válido e dentro do limite de tamanho configurado.
