# Sorteios ao vivo

**Status:** Disponível

## O que faz

O módulo **Sorteios ao vivo** permite realizar sorteios em tempo real com transparência e animação no telão:

- Embaralhamento criptográfico **Fisher-Yates** executado no servidor.
- Inscrição da plateia via QR Code ou link compartilhado (`/raffle/:code`).
- Seleção rápida de **1 a 10 ganhadores** por rodada.
- Contagem regressiva e revelação animada no telão, com atualização instantânea na tela do participante.

## Pré-requisitos

- Sessão de sorteio criada pelo organizador em **Sorteios ao vivo**.
- Conexão ativa com a API para registro de participantes e transmissão do resultado.

## Como usar

1. **Abrir o Telão do Sorteio**: Acesse **Sorteios ao vivo** e posicione o telão no projetor principal.
2. **Inscrição da plateia**: Os participantes escaneiam o QR Code exibido no telão e informam seus nomes.
3. **Configurar ganhadores**: Escolha a quantidade de ganhadores (1 a 10).
4. **Sortear**: Clique em **Sortear** para iniciar a contagem regressiva e revelar os vencedores.

## Limitações

- O sorteio exige conexão ativa com o servidor no momento da inscrição e da execução do sorteio.

## Solução de problemas

- **Participante não aparece na lista**: peça para recarregar a página de inscrição ou verificar se o código da sala está correto.
