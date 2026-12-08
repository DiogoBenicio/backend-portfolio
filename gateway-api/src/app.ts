import { trustFirstPrivateHop } from "./config/trustProxy";
import type { IncomingMessage } from "http";
import fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config/env";
import { AuthConfig } from "./config/authConfig";
import { buildCorsOptions } from "./config/corsConfig";
import { registerAuthGuard } from "./middleware/authGuard";
import { registerAuthRoutes } from "./routes/authRoutes";
import { TokenService } from "./services/TokenService";
import { registerRequestLogger } from "./middleware/requestLogger";
import { errorHandler } from "./middleware/errorHandler";
import { registerMetricsRoutes } from "./routes/metricsRoutes";
import { registerProxyRoutes } from "./routes/proxyRoutes";
import { normalizeUrl } from "./utils/normalizeUrl";

export interface BuildServerOptions {
  authConfig?: AuthConfig;
  corsOrigins?: readonly string[];
  tokenService?: TokenService;
}

export const defaultAuthConfig = (): AuthConfig => ({
  adminUsername: env.adminUsername,
  adminPasswordHash: env.adminPasswordHash,
  jwtSecret: env.jwtSecret,
});

export async function buildServer(options: BuildServerOptions = {}) {
  const server = fastify({
    logger: false, // log próprio via utils/logger
    trustProxy: trustFirstPrivateHop, // só o primeiro hop (Nginx), em rede privada
    ignoreTrailingSlash: true,
    rewriteUrl: (req: IncomingMessage) => normalizeUrl(req.url ?? "/"),
  });

  // ── Plugins ────────────────────────────────────────────────
  await server.register(
    cors,
    buildCorsOptions([...(options.corsOrigins ?? env.corsOrigins)]),
  );

  await server.register(rateLimit, {
    global: true,
    max: 500, // 500 req/min por IP
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    addHeaders: {
      "x-ratelimit-limit": true,
      "x-ratelimit-remaining": true,
      "x-ratelimit-reset": true,
      "retry-after": true,
    },
    errorResponseBuilder: (_req, context) => ({
      status: 429,
      error: "Too Many Requests",
      message: "Muitas requisições. Aguarde antes de tentar novamente.",
      retryAfter: context.after,
      retryAfterMs: context.ttl,
    }),
  });

  // ── Middleware global ───────────────────────────────────────
  registerRequestLogger(server);

  // ── Autenticação do administrador ───────────────────────────
  const authConfig = options.authConfig ?? defaultAuthConfig();
  const tokenService =
    options.tokenService ??
    new TokenService({
      secret: authConfig.jwtSecret,
      adminUsername: authConfig.adminUsername,
    });
  await registerAuthGuard(server, { config: authConfig, tokenService });
  await registerAuthRoutes(server, { config: authConfig, tokenService });

  // ── Health check ───────────────────────────────────────────
  const healthResponse = async () => ({
    status: "ok",
    service: "gateway-api",
    timestamp: new Date().toISOString(),
  });
  server.get("/health", healthResponse);
  server.get("/api/health", healthResponse); // acessível via Nginx /api/*

  server.get("/api/v1/health", async () => {
    const npsOk = await fetch(`${env.npsApiUrl}/api/v1/health`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => r.ok)
      .catch(() => false);
    return {
      status: "ok",
      service: "gateway-api",
      timestamp: new Date().toISOString(),
      upstream: {
        nps: npsOk ? "ok" : "down",
      },
    };
  });

  // ── Rotas ──────────────────────────────────────────────────
  registerMetricsRoutes(server);
  registerProxyRoutes(server);

  // ── Error handler ──────────────────────────────────────────
  server.setErrorHandler(errorHandler);

  // Rota não encontrada
  server.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      status: 404,
      error: "Not Found",
      message: "Endpoint não encontrado neste gateway",
    });
  });

  return server;
}
