export interface SensitiveDataCheckResult {
  safe: boolean;
  reasons: string[];
}

export class SensitiveDataFilter {
  private static SENSITIVE_PATTERNS = [
    { pattern: /\.env(\..+)?$/i, reason: "Arquivo de ambiente (.env)" },
    {
      pattern: /apiKey|api_key|secret|password|private_key/i,
      reason: "Palavra-chave sensível de credencial",
    },
    {
      pattern:
        /(sk-[a-zA-Z0-9_-]{20,}|cc_[a-zA-Z0-9_-]{20,}|ghp_[a-zA-Z0-9]{20,})/,
      reason: "Formato de token de API",
    },
    {
      pattern: /bearer\s+[a-zA-Z0-9_.-]{20,}/i,
      reason: "Token de autorização Bearer",
    },
    {
      pattern: /BEGIN (RSA|EC|PGP|OPENSSH|PRIVATE) KEY/,
      reason: "Chave criptográfica privada",
    },
    {
      pattern: /postgres:\/\/[^:]+:[^@]+@/,
      reason: "URL de conexão com senha embutida",
    },
    { pattern: /redis:\/\/[^:]+:[^@]+@/, reason: "URL Redis com credenciais" },
    {
      pattern: /participant_(email|phone|cpf|document)/i,
      reason: "Dado pessoal identificado de participante",
    },
  ];

  public static isSafeForFreeModel(task: {
    title: string;
    description?: string;
    affectedFiles?: string[];
    payload?: string;
  }): SensitiveDataCheckResult {
    const reasons: string[] = [];

    // Check affected files
    if (task.affectedFiles) {
      for (const file of task.affectedFiles) {
        if (
          file.includes(".env") ||
          file.endsWith(".pem") ||
          file.endsWith(".key")
        ) {
          reasons.push(
            `Arquivo restrito identificado nos arquivos afetados: ${file}`,
          );
        }
      }
    }

    // Check text contents
    const textToCheck = `${task.title} ${task.description || ""} ${task.payload || ""}`;
    for (const { pattern, reason } of this.SENSITIVE_PATTERNS) {
      if (pattern.test(textToCheck)) {
        reasons.push(reason);
      }
    }

    return {
      safe: reasons.length === 0,
      reasons,
    };
  }
}
