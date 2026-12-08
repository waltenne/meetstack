# Live Quiz & Word Cloud

**Status:** Disponível (`v0.1.0`)

## O que faz

O módulo **Interações ao vivo** (`@meetstack/module-live-interactions`) oferece duas experiências de engajamento em tempo real com a plateia:

- **Live Quiz**: competições interativas com cronômetro autoritativo no servidor, pontuação por velocidade ou fixa, ranking ao vivo e pódio cinematográfico em 3D (`Three.js`) com fallback automático em 2D.
- **Word Cloud**: coleta em tempo real de palavras da plateia, normalização de texto, moderação pelo organizador e 4 visualizações dinâmicas (**Clássica**, **Bolhas**, **Barras Animadas** e **Ranking**).

## Como usar

### Live Quiz

1. Crie uma sessão de quiz em **Interações ao vivo** e configure perguntas, alternativas e tempo limite.
2. Abra a visão de **Telão** no projetor para que os participantes escaneiem o QR Code pelo celular.
3. Avance as perguntas pelo controle do host; respostas e pontuações são validadas e calculadas exclusivamente no servidor.
4. Revele o ranking final no pódio animado ao encerrar a sessão.

### Word Cloud

1. Crie uma pergunta de nuvem de palavras e abra o **Telão** para a plateia.
2. Os participantes enviam palavras ou termos curtos pelo smartphone.
3. Modere as entradas em tempo real e alterne entre os 4 modos de visualização durante o evento.

## Observações

- Pontuação, cronômetros e moderação são autoritativos no backend (`apps/api`).
- A sincronização em tempo real requer conexão ativa via Socket.IO (namespaces `/quiz` e `/wordcloud`).
