# 05 — Especificação do Live Raffle: Painel Híbrido, Ticker de Palco e Áudio Procedural

## 1. Visão Geral e Arquitetura Híbrida

O **Live Raffle** do MeetStack é reformulado para ser uma ferramenta à prova de falhas em eventos reais. A principal inovação é a arquitetura híbrida de entrada de participantes: o organizador pode alternar livremente entre inscrições online em tempo real (via QR Code) e contingência local imediata (upload de CSV, colagem manual ou faixa numérica), garantindo que nenhum sorteio seja cancelado por falhas na rede Wi-Fi ou sinal 4G/5G.

As soluções descritas abaixo incorporam diretamente os padrões validados no projeto de referência `123123123123123` (`LocalRafflePanel`, `effects.ts`, `RaffleStageTicker`).

---

## 2. Painel do Organizador (`RaffleHostView`)

O painel administrativo do sorteio adota o design shadcn/ui Nova com paleta **Neutral Dark** e acentos **Violet** (`#8B5CF6`).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Live Raffle — Sorteio do Keynote                    [Status: Ativo]  [🔊 Áudio: Ligado]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [ 🌐 Participantes Online (QR) ]   [ 📋 Modo Local / Importação CSV (123123123) ]     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│  Entrada Rápida: [ 📄 Upload CSV ] [ ✍ Colar Lista ] [ 🔢 Faixa Numérica (1..N) ]      │
│                                                                                        │
│  Regras do Sorteio:                                                                    │
│  [x] Deduplicação Automática    [x] Remover ganhador da lista após sorteio            │
│  [x] Tempo de roleta: [ 8s ▾ ]  [x] Confetes no telão                                 │
│                                                                                        │
│  Total de Participantes Elegíveis: 248                                                 │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │ 1. Amanda Costa (CSV)       │ 4. Diego Ramos (Online)    │ 7. Gabriel Lima (Manual)│  │
│  │ 2. Bruno Silveira (Online) │ 5. Eduardo Neves (CSV)     │ 8. Helena Souza (CSV)   │  │
│  │ 3. Carlos Santana (Online) │ 6. Fernanda Dias (Online)  │ 9. Igor Meireles (CSV)  │  │
│  └──────────────────────────────────────────────────────────────────────────────────┘  │
│                                                                                        │
│  [  🎰 INICIAR SORTEIO NO PALCO (ESPAÇO)  ]   [ 🔄 Resetar Rodada ] [ 📥 Exportar CSV ] │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1. Abas de Origem de Participantes

O organizador conta com duas abas principais via Radix Tabs:

1. **Aba Online (Socket.IO):**
   - Coleta participantes que escanearam o QR Code em tempo real.
   - Mostra o contador de conexões ativas e a lista atualizada dinamicamente.
2. **Aba Local / Manual (`LocalRafflePanel`):**
   - Projetada para contingência ou eventos sem necessidade de engajamento mobile.
   - Oferece três sub-métodos de alimentação de dados:
     - **Upload de CSV (PapaParse):** O organizador arrasta o CSV de inscritos do Sympla, Eventbrite ou Google Sheets. O frontend mapeia dinamicamente as colunas de "Nome", "E-mail" e "Número do Ingresso".
     - **Colagem de Texto:** Campo de texto multilinhas (`Textarea`) onde o operador pode colar 500 nomes diretamente da área de transferência (um por linha).
     - **Faixa Numérica Sequencial (1 a N):** O operador define um intervalo inicial (ex: 1) e final (ex: 350) correspondente aos crachás ou pulseiras entregues na recepção do evento.

### 2.2. Motor de Deduplicação e Sanitização

- **Normalização de Strings:** Remove espaços em branco redundantes, padroniza maiúsculas/minúsculas e acentuação gráfica.
- **Similaridade Dice:** Detecta nomes com grafias quase idênticas (ex: "Mariana Souza" e "Mariana Sousa") e exibe um alerta de duplicidade opcional antes do início do sorteio.
- **Deduplicação de E-mail/ID:** Chaves únicas geradas por hash FNV-1a para garantir unicidade absoluta no conjunto de dados.

### 2.3. Persistência em LocalStorage e Exportação de Auditoria

- **Auto-Save:** Toda a lista de participantes e o histórico de rodadas são gravados a cada alteração em `localStorage`. Se a página for atualizada ou o notebook reiniciar, nenhum participante ou ganhador é perdido.
- **Exportação de Vencedores:** Botão para baixar relatório em `.csv` ou `.json` com Nome, Horário exato do sorteio, Método de entrada e ID de auditoria.

---

## 3. Telão do Palco (`RaffleStageView`)

O telão opera em `StageLayout` puro (16:9, sem barras de rolagem, fundo `#09090B`).

### 3.1. Ticker Rolante de Palco (`RaffleStageTicker`)

- Uma esteira horizontal na parte inferior da tela exibe os nomes dos participantes se movendo suavemente (`transform: translate3d`).
- Isso dá ao público a prova visual e transparente de que seu nome está concorrendo.
- No centro da tela, um display tipográfico imponente exibe o título do prêmio e a quantidade de concorrentes.

### 3.2. Animação da Roleta de Alta Tensão

Ao clicar em "Iniciar Sorteio" (ou pressionar a tecla `Espaço` no notebook do palco):

1. **Fase 1: Ticker Acelera (0 a 3s):** O ticker e o visor central entram em modo blur com nomes trocando em alta velocidade (a cada 30ms).
2. **Fase 2: Desaceleração Dramática (3 a 7s):** A troca de nomes vai desacelerando progressivamente em uma curva cúbica (`ease-out`). O público começa a ler os nomes que quase ganham, gerando suspense coletivo.
3. **Fase 3: Parada Criptográfica (7s a 8s):** A roleta trava no nome pré-determinado de forma segura pelo gerador de aleatoriedade do backend (ou `crypto.getRandomValues()` no modo local).
4. **Fase 4: Revelação e Explosão (8s em diante):**
   - O card do vencedor surge com animação de escala e brilho violeta (`#8B5CF6`).
   - O componente `ConfettiCanvas` dispara partículas celebrativas em todo o palco (se `prefers-reduced-motion` não estiver ativo).

---

## 4. Síntese Sonora Procedural via Web Audio API (`effects.ts`)

Para garantir que o som funcione em 100% dos eventos sem falhas de carregamento de arquivos externos, todos os efeitos sonoros são gerados proceduralmente via síntese de áudio:

```typescript
// Implementação baseada no módulo effects.ts de 123123123123123
export class RaffleAudioEffects {
  private ctx: AudioContext | null = null;

  private init() {
    if (!this.ctx) {
      this.ctx = new (
        window.AudioContext || (window as any).webkitAudioContext
      )();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  // Clique de roleta durante o giro
  playTick(frequency = 800) {
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(frequency, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.05);
  }

  // Rufar de tambores com ruído branco sintetizado
  playDrumRoll(duration = 4) {
    this.init();
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(200, this.ctx.currentTime);
    filter.Q.setValueAtTime(3, this.ctx.currentTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.4,
      this.ctx.currentTime + duration - 0.5,
    );
    gain.gain.linearRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  // Fanfarra triunfal no momento da revelação
  playFanfare() {
    this.init();
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // Acorde Dó Maior (C5, E5, G5, C6)
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + idx * 0.1);
      gain.gain.setValueAtTime(0.2, this.ctx!.currentTime + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx!.currentTime + idx * 0.1 + 1.2,
      );
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(this.ctx!.currentTime + idx * 0.1);
      osc.stop(this.ctx!.currentTime + idx * 0.1 + 1.2);
    });
  }
}
```

---

## 5. Tela do Participante no Celular (`RaffleJoinView`)

- **Interface Ultra-Leve:** Peso total de bundle menor que 15KB.
- **Formulário de Passo Único:** Apenas campo de "Seu Nome ou @handle" e botão de destaque violeta "Entrar no Sorteio".
- **Cartão de Bilhete Confirmado:** Ao enviar, o participante recebe um cartão estilizado com número de inscrição e status "Aguardando Início do Sorteio". O número é gravado em `localStorage`, para que ele possa recarregar a tela sem perder seu bilhete.
- **Notificação de Vitória:** Se o participante for sorteado, o celular vibra via `navigator.vibrate([200, 100, 200, 100, 500])` e a tela assume fundo dourado comemorativo: "PARABÉNS! VOCÊ FOI SORTEADO!".
