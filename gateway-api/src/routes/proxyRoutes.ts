import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import rateLimit from "@fastify/rate-limit";
import { proxyService } from "../services/ProxyService";
import { resolveUpstream } from "../config/routeConfig";
import { logger } from "../utils/logger";

// Handler compartilhado de proxy — encaminha para o upstream correto
async function proxyHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const resolved = resolveUpstream(request.url.split("?")[0]);

  if (!resolved) {
    return reply.status(404).send({
      status: 404,
      error: "Not Found",
      message: `Rota não encontrada: ${request.method} ${request.url}`,
    });
  }

  const query = request.query as Record<string, string | string[] | undefined>;

  try {
    const result = await proxyService.forward({
      baseUrl: resolved.baseUrl,
      path: resolved.rewrittenPath,
      method: request.method,
      headers: request.headers as Record<string, string | string[] | undefined>,
      query,
      body: request.body,
      clientIp: request.ip,
    });

    for (const [key, value] of Object.entries(result.headers)) {
      reply.header(key, value);
    }

    return reply.status(result.status).send(result.data);
  } catch (err) {
    logger.error(
      `Proxy: falha ao encaminhar  [${request.method} ${request.url}]  upstream=${resolved.baseUrl}`,
      err,
    );
    return reply.status(502).send({
      status: 502,
      error: "Bad Gateway",
      message:
        "Falha ao comunicar com o serviço de destino. Tente novamente em instantes.",
    });
  }
}

// Rate limit generoso para NPS — não pode bloquear quem quer deixar feedback
const NPS_RATE_LIMIT = {
  config: {
    rateLimit: {
      max: 300,
      timeWindow: "1 minute",
      errorResponseBuilder: (
        _req: unknown,
        context: { after: string; ttl: number },
      ) => ({
        status: 429,
        error: "Too Many Requests",
        message: "Muitas requisições. Aguarde antes de tentar novamente.",
        retryAfter: context.after,
        retryAfterMs: context.ttl,
      }),
    },
  },
};

// Limite para rotas de consulta pesada (demo)
const HEAVY_RATE_LIMIT = {
  config: {
    rateLimit: {
      max: 300,
      timeWindow: "1 minute",
      errorResponseBuilder: (
        _req: unknown,
        context: { after: string; ttl: number },
      ) => ({
        status: 429,
        error: "Too Many Requests",
        message: "Muitas requisições. Aguarde antes de tentar novamente.",
        retryAfter: context.after,
        retryAfterMs: context.ttl,
      }),
    },
  },
};

// Limite de cota do provedor (OpenWeather): 60 req/min por IP, somado entre
// by-coords, geocode e geocode/reverse. O @fastify/rate-limit 9.1.0 não tem
// groupId e conta por rota; por isso as três rotas ficam em um escopo
// encapsulado com o plugin em modo global (um único contador por IP).
const QUOTA_RATE_LIMIT_OPTIONS = {
  global: true,
  max: 60,
  timeWindow: "1 minute",
  keyGenerator: (req: { ip: string }) => req.ip,
  errorResponseBuilder: (
    _req: unknown,
    context: { after: string; ttl: number },
  ) => ({
    status: 429,
    error: "Too Many Requests",
    message: "Muitas requisições. Aguarde antes de tentar novamente.",
    retryAfter: context.after,
    retryAfterMs: context.ttl,
  }),
};

export function registerProxyRoutes(server: FastifyInstance): void {
  // Rotas sensíveis com rate limit próprio (300 req/min) — OPTIONS excluído (preflight CORS)
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
    server.route({
      method,
      url: "/api/weather/sensors",
      ...HEAVY_RATE_LIMIT,
      handler: proxyHandler,
    });
    server.route({
      method,
      url: "/api/weather/calendar",
      ...HEAVY_RATE_LIMIT,
      handler: proxyHandler,
    });
    server.route({
      method,
      url: "/api/weather/populate",
      ...HEAVY_RATE_LIMIT,
      handler: proxyHandler,
    });
  }

  // Rotas que consomem a cota do provedor — 60 req/min compartilhado, OPTIONS excluído
  server.register(async (scope) => {
    await scope.register(rateLimit, QUOTA_RATE_LIMIT_OPTIONS);
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
      for (const url of [
        "/api/weather/current/by-coords",
        "/api/weather/geocode",
        "/api/weather/geocode/reverse",
      ]) {
        scope.route({ method, url, handler: proxyHandler });
      }
    }
  });

  // NPS com rate limit próprio generoso — OPTIONS excluído
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
    server.route({
      method,
      url: "/api/nps/*",
      ...NPS_RATE_LIMIT,
      handler: proxyHandler,
    });
  }

  // Captura todas as rotas restantes de /api/weather/*
  server.all(
    "/api/weather/*",
    async (request: FastifyRequest, reply: FastifyReply) => {
      return proxyHandler(request, reply);
    },
  );
}
