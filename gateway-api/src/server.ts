import fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config/env";
import { registerRequestLogger } from "./middleware/requestLogger";
import { errorHandler } from "./middleware/errorHandler";
import { registerMetricsRoutes } from "./routes/metricsRoutes";
import { registerProxyRoutes } from "./routes/proxyRoutes";
import { logger, printBanner } from "./utils/logger";
import { normalizeUrl } from "./utils/normalizeUrl";

async function buildServer() {
  const server = fastify({
    logger: false, // log próprio via utils/logger
    trustProxy: 1, // confiar apenas no primeiro hop (Nginx)
    ignoreTrailingSlash: true,
    rewriteUrl: (req) => normalizeUrl(req.url ?? "/"),
  });

  // ── Plugins ────────────────────────────────────────────────
  await server.register(cors, {
    origin: env.corsOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    credentials: true,
  });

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

async function main() {
  // Handlers globais de erros não capturados
  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled Promise Rejection:", reason);
    process.exit(1);
  });
  process.on("uncaughtException", (err) => {
    logger.error("Uncaught Exception:", err);
    process.exit(1);
  });

  printBanner();

  const server = await buildServer();

  try {
    await server.listen({ port: env.port, host: "0.0.0.0" });
    logger.info(`Gateway-API rodando em http://0.0.0.0:${env.port}`);
    logger.info(`Upstream Weather → ${process.env.WEATHER_API_URL}`);
    logger.info(`Upstream NPS    → ${process.env.NPS_API_URL}`);
  } catch (err) {
    const unknownErr = err as Error | string | null | undefined;
    logger.error(
      "Falha ao iniciar servidor",
      unknownErr instanceof Error ? unknownErr : new Error(String(unknownErr)),
    );
    process.exit(1);
  }

  const shutdown = async () => {
    logger.info("Encerrando Gateway-API...");
    await server.close();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main();
