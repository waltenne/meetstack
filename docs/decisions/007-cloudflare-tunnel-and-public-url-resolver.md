# ADR 007: Cloudflare Tunnel e Resolução de URLs Públicas (PublicUrlResolver)

## Status

Aceito

## Contexto

Em eventos presenciais, meetups e conferências, o MeetStack precisa conectar participantes aos telões interativos por meio de smartphones escaneando QR Codes. Frequentemente o ambiente de rede local é restrito, atrás de NAT/CGNAT ou sem IP público estático. Além disso, expor credenciais de organizador ou tokens de sessão nos QR Codes violaria os princípios de segurança do projeto.

## Decisão

1. **PublicUrlResolver Centralizado:** Um serviço no `@meetstack/core/server` responsável por resolver o endpoint público acessível para participantes de uma sessão (`${publicBaseUrl}/session/${sessionCode}`).
2. **Modos de Operação Configuráveis (`TUNNEL_MODE`):**
   - `auto`: Prioriza `PUBLIC_URL` se fornecido; se ausente, utiliza `TUNNEL_URL`; se nenhum estiver configurado, lança erro explícito exigindo configuração válida.
   - `quick`: Requer obrigatoriamente `TUNNEL_URL` atribuído pelo Cloudflare Quick Tunnel.
   - `named`: Utiliza `PUBLIC_URL` ou `TUNNEL_URL` atribuído ao túnel autenticado via token.
   - `off`: Requer obrigatoriamente `PUBLIC_URL` apontando para a URL pública configurada para o evento, ignorando qualquer túnel.
3. **Garantia de Origem Pública Segura:** A origem deve ser estritamente HTTPS e pública. O resolver rejeita proativamente `http://`, portas não padrão, credenciais (`user:pass`), parâmetros de busca (`?token=`), caminhos adicionais, IPs literais e domínios locais/privados (`localhost`, `*.internal`, `*.local`, `127.0.0.1`, `nip.io`). Sem uma origem pública válida, o resolver falha de forma ruidosa em vez de vazar nomes internos de contêineres ou endereços de rede privada.
4. **Geração de QR Codes Sanitizados:** O gerador de QR Code opera via biblioteca `qrcode`, produzindo PNG DataURL ou SVG a partir da URL pública resolvida, garantindo que nenhum token de administração ou segredo seja exposto aos participantes.
5. **Isolamento de Contêiner:** O túnel roda como um serviço desacoplado no `docker-compose.yml` sob profile `tunnel`, ativável sob demanda via `make tunnel-up`.

## Consequências

- **Positivas:**
  - Facilidade de demonstração e uso imediato em eventos reais sem necessidade de configuração complexa de portas ou roteadores.
  - Segurança reforçada: participantes só recebem rotas públicas sanitizadas.
  - Baixo acoplamento: o backend não depende da infraestrutura de túnel para executar sua lógica principal.
- **Negativas / Mitigações:**
  - O modo `quick` gera URLs dinâmicas que podem mudar a cada reinicialização; em eventos de produção, recomenda-se o modo `named` ou `PUBLIC_URL` estática com domínio próprio.
