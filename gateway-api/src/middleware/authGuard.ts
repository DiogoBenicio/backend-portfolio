import { FastifyInstance } from "fastify";
import { AuthConfig, isAuthConfigured } from "../config/authConfig";
import { isProtected } from "../config/protectedRoutes";
import { TokenService } from "../services/TokenService";

export interface AuthGuardDeps {
  config: AuthConfig;
  tokenService: TokenService;
}

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * onRequest global: decide pela tabela de rotas (método + caminho público já
 * normalizado por rewriteUrl) antes do proxy, para que 401/403/503 nunca
 * cheguem ao upstream. Rotas públicas passam sem olhar o Authorization.
 */
export async function registerAuthGuard(
  server: FastifyInstance,
  { config, tokenService }: AuthGuardDeps,
): Promise<void> {
  const configured = isAuthConfigured(config);

  server.addHook("onRequest", async (request, reply) => {
    if (!isProtected(request.method, request.url)) return;

    reply.header("cache-control", "no-store");

    if (!configured) {
      return reply.status(503).send({
        status: 503,
        error: "Service Unavailable",
        message: "Autenticação não configurada",
      });
    }

    const match = BEARER.exec(request.headers.authorization ?? "");
    if (!match) {
      return reply.status(401).send({
        status: 401,
        error: "Unauthorized",
        message: "Autenticação necessária",
      });
    }

    const result = await tokenService.verifyAccessToken(match[1]);
    if (result.valid) return;

    if (result.reason === "expired") {
      return reply.status(401).send({
        status: 401,
        error: "Unauthorized",
        message: "Sessão expirada",
      });
    }
    return reply.status(403).send({
      status: 403,
      error: "Forbidden",
      message: "Token inválido",
    });
  });
}
