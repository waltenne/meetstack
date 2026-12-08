# Mascot Racer

**Status:** Disponível (`v0.1.0`)

## O que faz

O módulo **Mascot Racer** (`@meetstack/module-mascot-racer`) transforma sorteios em corridas animadas em 3D / Pixel Art com **Three.js**, mantendo a escolha dos ganhadores criptograficamente autoritativa no servidor:

- **Resultado autoritativo no servidor**: os vencedores são definidos no backend com CSPRNG (`node:crypto.randomInt`) antes da execução da corrida animada.
- **6 temas visuais** e **escalonamento de pelotão** para eventos de 5 a 500 participantes.
- **Mascotes personalizados**: permite upload de imagens PNG ou WebP (`<= 400 KB`; uploads SVG são rejeitados por segurança).
- **Entrada mobile-first**: participantes entram via QR Code ou código de 6 caracteres em `/racer/join`.

## Como usar

1. Abra o **Mascot Racer** no painel e configure o tema da pista, conjunto de mascotes e quantidade de ganhadores.
2. Abra o **Telão da Corrida** (`/racer/stage`) no projetor para que os participantes escaneiem o QR Code e escolham seu mascote.
3. Confirme o ready check e inicie a corrida para exibir a chegada animada e a revelação dos vencedores.

## Limitações

- Requer conexão ativa com a API e Socket.IO durante a inscrição e execução da corrida.
- Uploads de mascotes personalizados aceitam apenas PNG e WebP até 400 KB.
