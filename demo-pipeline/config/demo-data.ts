export type DemoLocale = "en" | "pt-BR";

export interface DemoParticipant {
  name: string;
  handle: string;
  mascotSpecies: string;
  mascotPalette: string;
}

export const DEMO_EVENT = {
  name: "MeetStack Community Summit",
  repoUrl: "github.com/waltenne/meetstack",
  version: "v0.1.0",
} as const;

/**
 * 24 fictional participants for MeetStack Community Summit.
 * Deterministic, synthetic data only — no real personal data or credentials.
 */
export const DEMO_PARTICIPANTS: DemoParticipant[] = [
  {
    name: "Ana Costa",
    handle: "@anacosta",
    mascotSpecies: "capybara",
    mascotPalette: "original",
  },
  {
    name: "Lucas Silva",
    handle: "@lucassilva",
    mascotSpecies: "robot",
    mascotPalette: "blue",
  },
  {
    name: "Maya Chen",
    handle: "@mayachen",
    mascotSpecies: "frog",
    mascotPalette: "mint",
  },
  {
    name: "Liam O'Connor",
    handle: "@liamoc",
    mascotSpecies: "duck",
    mascotPalette: "gold",
  },
  {
    name: "Sofia Mendes",
    handle: "@sofiam",
    mascotSpecies: "cat",
    mascotPalette: "purple",
  },
  {
    name: "Noah Patel",
    handle: "@noahp",
    mascotSpecies: "penguin",
    mascotPalette: "blue",
  },
  {
    name: "Clara Rossi",
    handle: "@clarar",
    mascotSpecies: "cachorro-caramelo",
    mascotPalette: "original",
  },
  {
    name: "Mateo Alvarez",
    handle: "@mateoa",
    mascotSpecies: "tigre",
    mascotPalette: "gold",
  },
  {
    name: "Elena Novak",
    handle: "@elenan",
    mascotSpecies: "rabbit",
    mascotPalette: "pink",
  },
  {
    name: "Kenji Sato",
    handle: "@kenjis",
    mascotSpecies: "hedgehog",
    mascotPalette: "mint",
  },
  {
    name: "Beatriz Lima",
    handle: "@bialima",
    mascotSpecies: "pig",
    mascotPalette: "pink",
  },
  {
    name: "Daniel Kim",
    handle: "@dankim",
    mascotSpecies: "hamster",
    mascotPalette: "gold",
  },
  {
    name: "Priya Nair",
    handle: "@priyan",
    mascotSpecies: "ghost",
    mascotPalette: "purple",
  },
  {
    name: "Gabriel Rocha",
    handle: "@grocha",
    mascotSpecies: "jacare",
    mascotPalette: "mint",
  },
  {
    name: "Hannah Brooks",
    handle: "@hbrooks",
    mascotSpecies: "picapau",
    mascotPalette: "original",
  },
  {
    name: "Rafael Torres",
    handle: "@rtorres",
    mascotSpecies: "periquito",
    mascotPalette: "mint",
  },
  {
    name: "Chloe Laurent",
    handle: "@claurent",
    mascotSpecies: "urso",
    mascotPalette: "original",
  },
  {
    name: "Omar Farooq",
    handle: "@ofarooq",
    mascotSpecies: "mouse",
    mascotPalette: "blue",
  },
  {
    name: "Julia Ferreira",
    handle: "@jferreira",
    mascotSpecies: "capybara",
    mascotPalette: "mint",
  },
  {
    name: "Ethan Park",
    handle: "@epark",
    mascotSpecies: "robot",
    mascotPalette: "purple",
  },
  {
    name: "Isabela Nunes",
    handle: "@inunes",
    mascotSpecies: "cat",
    mascotPalette: "pink",
  },
  {
    name: "Samuel Weber",
    handle: "@sweber",
    mascotSpecies: "duck",
    mascotPalette: "original",
  },
  {
    name: "Lina Berg",
    handle: "@lberg",
    mascotSpecies: "penguin",
    mascotPalette: "purple",
  },
  {
    name: "Diego Morales",
    handle: "@dmorales",
    mascotSpecies: "frog",
    mascotPalette: "gold",
  },
];

export interface DemoSlide {
  title: string;
  body: string;
  speakerNotes: string;
}

export const DEMO_PRESENTATION: Record<
  DemoLocale,
  {
    title: string;
    subtitle: string;
    slides: DemoSlide[];
    qaQuestions: Array<{ author: string; text: string }>;
    sharedLink: { title: string; url: string };
  }
> = {
  en: {
    title: "MeetStack Community Summit — Keynote",
    subtitle: "Open-Source, Local-First Event Engagement",
    slides: [
      {
        title: "MeetStack Community Summit",
        body: "# MeetStack Community Summit\n\n**The Open-Source Event Operating System**\n\n- Local-first & self-hosted by design\n- Zero vendor lock-in for communities\n- Real-time engagement on any stage",
        speakerNotes:
          "Welcome everyone to MeetStack Community Summit! Invite attendees to scan the QR code.",
      },
      {
        title: "Why Local-First Matters on Stage",
        body: "## Built for Real-World Venues\n\n- **Offline-Resilient Stage**: Slides stay smooth even if venue Wi-Fi drops\n- **Instant QR Join**: No app downloads, no attendee accounts\n- **Modular Layer 1**: Presentations, Quiz, Word Cloud, Draw & Mascot Racer",
        speakerNotes:
          "Highlight how MeetStack runs on a single laptop or Docker Compose stack.",
      },
      {
        title: "Real-Time Audience Interaction",
        body: "## Turn Listeners into Participants\n\n- Live emoji reactions floating across the stage\n- Moderated Q&A submitted straight from phones\n- Shared links delivered on demand to every device",
        speakerNotes:
          "Encourage the audience to send reactions and drop questions in Q&A right now.",
      },
      {
        title: "Open Source & Community Driven",
        body: "## Shipped with v0.1.0\n\n- MIT Licensed & Docker-ready\n- PostgreSQL, Redis & S3 optional — in-memory fallback included\n- Join us at `github.com/waltenne/meetstack`",
        speakerNotes:
          "Wrap up and invite everyone to the Live Quiz right after the keynote.",
      },
    ],
    qaQuestions: [
      {
        author: "Maya Chen",
        text: "Can MeetStack run completely offline on a local laptop during a meetup?",
      },
      {
        author: "Lucas Silva",
        text: "Does Live Presentations support Slidev and PDF deck imports?",
      },
      {
        author: "Ana Costa",
        text: "How many attendees can join a single live session via QR code?",
      },
    ],
    sharedLink: {
      title: "MeetStack GitHub Repository",
      url: "https://github.com/waltenne/meetstack",
    },
  },
  "pt-BR": {
    title: "MeetStack Community Summit — Keynote",
    subtitle: "Engajamento em Eventos Open Source e Local-First",
    slides: [
      {
        title: "MeetStack Community Summit",
        body: "# MeetStack Community Summit\n\n**O Event Operating System Open Source**\n\n- Local-first e self-hosted desde a arquitetura\n- Sem lock-in para comunidades tech\n- Engajamento em tempo real em qualquer palco",
        speakerNotes:
          "Boas-vindas ao MeetStack Community Summit! Convide todos a escanear o QR Code.",
      },
      {
        title: "Por que Local-First Importa no Palco",
        body: "## Feito para Eventos Reais\n\n- **Telão Offline-First**: Slides fluem mesmo sem internet no auditório\n- **Acesso via QR Code**: Sem instalar app, sem cadastro\n- **Layer 1 Modular**: Apresentações, Quiz, Nuvem de Palavras, Sorteio e Mascot Racer",
        speakerNotes:
          "Destaque que o MeetStack roda em um notebook ou via Docker Compose.",
      },
      {
        title: "Interação em Tempo Real com a Plateia",
        body: "## Transforme Ouvintes em Participantes\n\n- Reações ao vivo flutuando no telão\n- Perguntas de Q&A enviadas direto do celular\n- Links compartilhados sob demanda para todos",
        speakerNotes: "Incentive a plateia a enviar reações e perguntas agora.",
      },
      {
        title: "Open Source e Feito pela Comunidade",
        body: "## Disponível na v0.1.0\n\n- Licença MIT e pronto para Docker\n- PostgreSQL, Redis e S3 opcionais\n- Conheça em `github.com/waltenne/meetstack`",
        speakerNotes:
          "Encerre convidando todos para o Live Quiz logo em seguida.",
      },
    ],
    qaQuestions: [
      {
        author: "Maya Chen",
        text: "O MeetStack funciona 100% offline em um notebook local durante meetups?",
      },
      {
        author: "Lucas Silva",
        text: "O Live Presentations suporta importação de decks Slidev e PDF?",
      },
      {
        author: "Ana Costa",
        text: "Quantos participantes podem entrar via QR Code na mesma sessão?",
      },
    ],
    sharedLink: {
      title: "Repositório MeetStack no GitHub",
      url: "https://github.com/waltenne/meetstack",
    },
  },
};

export interface DemoQuizQuestion {
  prompt: string;
  timeLimitSeconds: number;
  options: Array<{ text: string; isCorrect: boolean }>;
}

export const DEMO_QUIZ: Record<
  DemoLocale,
  {
    title: string;
    description: string;
    questions: DemoQuizQuestion[];
  }
> = {
  en: {
    title: "MeetStack Summit — Tech Trivia",
    description:
      "Fast-paced open-source & engineering trivia for MeetStack Community Summit.",
    questions: [
      {
        prompt:
          "Which architecture principle lets MeetStack run reliably even when venue Wi-Fi drops?",
        timeLimitSeconds: 12,
        options: [
          { text: "Local-First", isCorrect: true },
          { text: "Cloud-Only Polling", isCorrect: false },
          { text: "Manual CSV Sync", isCorrect: false },
          { text: "FTP Broadcast", isCorrect: false },
        ],
      },
      {
        prompt:
          "Which Web API powers real-time bidirectional updates between Stage and Audience?",
        timeLimitSeconds: 12,
        options: [
          { text: "WebSockets / Socket.IO", isCorrect: true },
          { text: "SMTP Relay", isCorrect: false },
          { text: "XML-RPC", isCorrect: false },
          { text: "LocalStorage Polling", isCorrect: false },
        ],
      },
    ],
  },
  "pt-BR": {
    title: "MeetStack Summit — Tech Trivia",
    description:
      "Quiz interativo de tecnologia e open source no MeetStack Community Summit.",
    questions: [
      {
        prompt:
          "Qual princípio permite que o MeetStack funcione mesmo quando o Wi-Fi do evento oscila?",
        timeLimitSeconds: 12,
        options: [
          { text: "Local-First", isCorrect: true },
          { text: "Polling apenas na nuvem", isCorrect: false },
          { text: "Sincronização manual via CSV", isCorrect: false },
          { text: "Broadcast via FTP", isCorrect: false },
        ],
      },
      {
        prompt:
          "Qual tecnologia garante sincronização bidirecional em tempo real entre telão e plateia?",
        timeLimitSeconds: 12,
        options: [
          { text: "WebSockets / Socket.IO", isCorrect: true },
          { text: "SMTP Relay", isCorrect: false },
          { text: "XML-RPC", isCorrect: false },
          { text: "Polling de arquivo local", isCorrect: false },
        ],
      },
    ],
  },
};

export const DEMO_WORD_CLOUD: Record<
  DemoLocale,
  {
    title: string;
    prompt: string;
    responses: string[];
  }
> = {
  en: {
    title: "MeetStack Community Summit — Pulse",
    prompt: "What makes a developer conference unforgettable?",
    responses: [
      "Open Source",
      "Community",
      "Live Demos",
      "Open Source",
      "Networking",
      "Local-First",
      "Community",
      "TypeScript",
      "Real-Time",
      "Open Source",
      "Workshops",
      "Live Demos",
      "Community",
      "Docker",
      "Lightning Talks",
      "Local-First",
      "Open Source",
      "Real-Time",
      "Hallway Track",
      "Community",
      "Live Demos",
      "Self-Hosted",
      "Feedback",
      "Open Source",
      "Innovation",
      "Community",
      "Interactive",
      "Local-First",
    ],
  },
  "pt-BR": {
    title: "MeetStack Community Summit — Pulso",
    prompt: "O que torna um evento de tecnologia inesquecível?",
    responses: [
      "Open Source",
      "Comunidade",
      "Demos ao Vivo",
      "Open Source",
      "Networking",
      "Local-First",
      "Comunidade",
      "TypeScript",
      "Tempo Real",
      "Open Source",
      "Workshops",
      "Demos ao Vivo",
      "Comunidade",
      "Docker",
      "Lightning Talks",
      "Local-First",
      "Open Source",
      "Tempo Real",
      "Troca de Ideias",
      "Comunidade",
      "Demos ao Vivo",
      "Self-Hosted",
      "Interação",
      "Open Source",
      "Inovação",
      "Comunidade",
      "Engajamento",
      "Local-First",
    ],
  },
};

export const DEMO_RAFFLE: Record<
  DemoLocale,
  {
    title: string;
    prize: string;
  }
> = {
  en: {
    title: "MeetStack Community Summit — Swag Giveaway",
    prize: "Mechanical Keyboard + MeetStack Edition Hoodie",
  },
  "pt-BR": {
    title: "MeetStack Community Summit — Sorteio Oficial",
    prize: "Teclado Mecânico + Moletom MeetStack Edition",
  },
};

export const DEMO_MASCOT_RACER: Record<
  DemoLocale,
  {
    title: string;
    trackId: string;
  }
> = {
  en: {
    title: "MeetStack Summit Grand Prix",
    trackId: "community-festival",
  },
  "pt-BR": {
    title: "Grande Prêmio MeetStack Summit",
    trackId: "community-festival",
  },
};
