import { PresentationDeckSchema } from "@meetstack/contracts";

export const DEMO_PRESENTATION_DECK = PresentationDeckSchema.parse({
  id: "e5a32b21-4f1b-4d43-a629-8a39a799c011",
  title: "MeetStack: O Event OS para a Nova Geração de Comunidades",
  description:
    "Apresentação oficial demonstrando a arquitetura modular, interação em tempo real e resiliência offline.",
  author: "MeetStack Core Team",
  targetDurationMinutes: 15,
  createdAt: "2026-03-01T12:00:00.000Z",
  updatedAt: "2026-03-01T12:00:00.000Z",
  links: [
    {
      id: "link-meetstack-github",
      title: "Repositório Oficial do MeetStack",
      url: "https://github.com/meetstack/meetstack",
      released: true,
      releasedAt: "2026-03-01T12:00:00.000Z",
    },
  ],
  slides: [
    {
      id: "slide-0-qr",
      order: 0,
      title: "Participe da Sessão ao Vivo",
      kind: "title",
      block: "Abertura",
      minute: "0:00",
      content: `# Conecte seu Smartphone Agora
### Aponte a câmera para o QR Code e participe da apresentação
- **Interação em Tempo Real:** Envie reações, palmas e feedback ao vivo
- **Links Compartilhados:** Acesse repositórios e materiais com um toque
- **Sem Instalação:** Funciona instantaneamente no navegador do seu celular`,
      notes:
        "Boas-vindas a todos! Peça para a plateia apontar a câmera do celular para o QR Code no telão e se conectar antes de iniciar a palestra.",
      visualType: "markdown",
      durationSeconds: 120,
      steps: [
        {
          id: "s0-1",
          order: 0,
          content: "1. Aponte a câmera para o QR Code",
        },
        {
          id: "s0-2",
          order: 1,
          content: "2. Acesse a sessão sem instalar nada",
        },
        {
          id: "s0-3",
          order: 2,
          content: "3. Reaja e receba links em tempo real",
        },
      ],
    },
    {
      id: "slide-1",
      order: 1,
      title: "MeetStack — The Modern Event OS",
      kind: "statement",
      block: "Introdução",
      minute: "1:30",
      content: `### A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups

- **Arquitetura Modular:** Ferramentas plugáveis e desacopladas
- **Tempo Real & Interatividade:** Engajamento dinâmico com a plateia
- **Resiliência Offline:** O palco nunca cai, mesmo sem internet`,
      notes:
        "Comece introduzindo a proposta do MeetStack como um sistema operacional unificado para encontros de tecnologia.",
      visualType: "markdown",
      durationSeconds: 90,
      imageUrl:
        "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='200' viewBox='0 0 400 200'><rect width='400' height='200' rx='12' fill='%231e293b'/><text x='200' y='105' font-family='sans-serif' font-size='18' font-weight='bold' fill='%2360a5fa' text-anchor='middle'>MeetStack Live Architecture</text></svg>",
      steps: [
        {
          id: "s1-1",
          order: 0,
          content: "Visão Geral: Apresentação da plataforma MeetStack",
        },
        {
          id: "s1-2",
          order: 1,
          content: "Pilares: Modularidade, Tempo Real e Resiliência",
        },
      ],
    },
    {
      id: "slide-2",
      order: 2,
      title: "O Desafio: Fragmentação no Palco",
      kind: "content",
      block: "Problema",
      minute: "3:30",
      content: `### O Problema que Todo Organizador Enfrenta:
1. **Soluções Desconexas:** Sorteios em uma aba, slides em outra, formulários dispersos
2. **Quedas de Conexão:** O Wi-Fi do local oscila e a apresentação congela
3. **Falta de Engajamento:** A plateia assiste passivamente sem canal direto de interação`,
      notes:
        "Enfatize a dor real de organizar conferências e meetups: o palestrante perde o foco alternando entre ferramentas e o medo constante da internet do local cair.",
      visualType: "markdown",
      durationSeconds: 120,
      steps: [
        {
          id: "s2-1",
          order: 0,
          content: "Fragmentação: Muitas ferramentas dispersas",
        },
        {
          id: "s2-2",
          order: 1,
          content: "Instabilidade: Redes Wi-Fi instáveis em auditórios",
        },
        {
          id: "s2-3",
          order: 2,
          content: "Engajamento Passivo: A plateia desconectada",
        },
      ],
    },
    {
      id: "slide-3",
      order: 3,
      title: "Arquitetura Modular & Monorepo",
      kind: "content",
      block: "Arquitetura",
      minute: "6:00",
      content: `\`\`\`typescript
// Contrato Limpo & Desacoplado no Monorepo
interface EventToolManifest {
  id: "live-presentations" | "live-raffle";
  name: string;
  version: "0.1.0";
  contracts: { sessions: true; realtime: true };
}

// PostgreSQL para Verdade · Redis para Efêmero · LocalStorage para Offline
\`\`\``,
      notes:
        "Explique a engenharia por trás do MeetStack: monorepo Turborepo com TypeScript, contratos tipados com Zod e Drizzle ORM, permitindo adicionar novos módulos sem reescrever a base.",
      visualType: "code",
      codeLanguage: "typescript",
      durationSeconds: 120,
      steps: [
        {
          id: "s3-1",
          order: 0,
          content: "Monorepo pnpm & Turbo: Tipagem compartilhada ponta a ponta",
        },
        {
          id: "s3-2",
          order: 1,
          content: "Contratos Estritos: Zod schemas e Drizzle ORM",
        },
      ],
    },
    {
      id: "slide-4",
      order: 4,
      title: "Interatividade & Telão Inteligente",
      kind: "content",
      block: "Ao Vivo",
      minute: "9:00",
      content: `### Dinâmica ao Vivo para a Plateia:
- **QR Code Instantâneo:** Entrada sem cadastro nem atrito
- **Reações em Tempo Real:** Emojis flutuantes projetados no telão
- **Compartilhamento de Links:** Repositórios e artigos liberados sob demanda
- **Controle Remoto no Celular:** Teleprompter com notas de orador e pacing timer`,
      notes:
        "Convide o público a apontar o celular para o QR Code projetado no canto do telão e testar o envio de reações ao vivo! Mostre como as reações sobem na tela.",
      visualType: "markdown",
      durationSeconds: 120,
      steps: [
        {
          id: "s4-1",
          order: 0,
          content: "Entrada via QR Code: Acesso direto pelo smartphone",
        },
        {
          id: "s4-2",
          order: 1,
          content: "Reações e Links: Interação bidirecional sem ruído",
        },
        {
          id: "s4-3",
          order: 2,
          content: "Controle Remoto: O palestrante domina o tempo",
        },
      ],
    },
    {
      id: "slide-5",
      order: 5,
      title: "Resiliência Offline & O Futuro",
      kind: "final",
      block: "Conclusão",
      minute: "12:00",
      content: `> "A tecnologia de um evento deve ser invisível: se a internet cair, a palestra continua sem interrupções."

### Próximos Passos do MeetStack:
- Quizzes e enquetes interativas ao vivo
- Sorteios sincronizados com a lista de presença
- Gestão completa de crachás, credenciamento e CRM`,
      notes:
        "Finalize reforçando a garantia de que a apresentação continuará rodando localmente mesmo em modo avião. Abra para perguntas da plateia e mostre o link do GitHub.",
      visualType: "quote",
      durationSeconds: 90,
      steps: [
        {
          id: "s5-1",
          order: 0,
          content: "Garantia Offline: Navegação local garantida",
        },
        {
          id: "s5-2",
          order: 1,
          content: "Visão Event OS: ERP, CRM e Live Engagement",
        },
      ],
    },
  ],
});
