import Fastify, { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import bcrypt from "bcryptjs";
import { errorHandler } from "../../middleware/errorHandler";
import { registerProxyRoutes } from "../../routes/proxyRoutes";
import { registerAuthGuard } from "../../middleware/authGuard";
import { registerAuthRoutes } from "../../routes/authRoutes";
import { TokenService } from "../../services/TokenService";
import type { AuthConfig } from "../../config/authConfig";
import { normalizeUrl } from "../../utils/normalizeUrl";

export const ADMIN_USERNAME = "admin";
export const ADMIN_PASSWORD = "senha-correta-123";
export const JWT_SECRET = "s".repeat(48);
export const T0 = Date.UTC(2026, 0, 15, 12, 0, 0);

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const DAY = 24 * 60 * MINUTE;

// bcrypt com custo 4 só nos testes (o custo 12 da produção deixaria o suite lento)
const PASSWORD_HASH = bcrypt.hashSync(ADMIN_PASSWORD, 4);

export function makeConfig(overrides: Partial<AuthConfig> = {}): AuthConfig {
  return {
    adminUsername: ADMIN_USERNAME,
    adminPasswordHash: PASSWORD_HASH,
    jwtSecret: JWT_SECRET,
    ...overrides,
  };
}

export interface FakeClock {
  now: () => number;
  advance: (ms: number) => void;
}

export function makeClock(start: number = T0): FakeClock {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

export interface BuildAppOptions {
  config?: AuthConfig;
  clock?: FakeClock;
  tokenService?: TokenService;
  withProxy?: boolean;
  withCors?: boolean;
}

export interface TestApp {
  app: FastifyInstance;
  tokens: TokenService;
  clock: FakeClock;
  config: AuthConfig;
}

/**
 * Monta o gateway mínimo para testar autenticação: mesmo rewriteUrl, mesmo
 * error handler e mesmo rate limit global do server.ts. A ordem é a que a
 * implementação deve seguir no server.ts: guard antes das rotas de proxy.
 */
export async function buildAuthApp(
  options: BuildAppOptions = {},
): Promise<TestApp> {
  const clock = options.clock ?? makeClock();
  const config = options.config ?? makeConfig();
  const tokens =
    options.tokenService ??
    new TokenService({
      secret: config.jwtSecret,
      adminUsername: config.adminUsername,
      now: clock.now,
    });

  const app = Fastify({
    logger: false,
    ignoreTrailingSlash: true,
    rewriteUrl: (req) => normalizeUrl(req.url ?? "/"),
  });

  if (options.withCors) {
    await app.register(cors, {
      origin: ["http://localhost"],
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    });
  }
  await app.register(rateLimit, {
    global: true,
    max: 500,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: (_req, context) => ({
      status: 429,
      error: "Too Many Requests",
      message: "Muitas requisições. Aguarde antes de tentar novamente.",
      retryAfter: context.after,
      retryAfterMs: context.ttl,
    }),
  });

  await registerAuthGuard(app, { config, tokenService: tokens });
  await registerAuthRoutes(app, { config, tokenService: tokens });
  if (options.withProxy) {
    registerProxyRoutes(app);
  }
  app.setErrorHandler(errorHandler);
  await app.ready();
  return { app, tokens, clock, config };
}

export interface ParsedCookie {
  name: string;
  value: string;
  attributes: Record<string, string | true>;
  raw: string;
}

/** Interpreta um cabeçalho Set-Cookie (atributos em minúsculas). */
export function parseSetCookie(raw: string): ParsedCookie {
  const [pair, ...rest] = raw.split(";").map((p) => p.trim());
  const eq = pair.indexOf("=");
  const attributes: Record<string, string | true> = {};
  for (const part of rest) {
    const idx = part.indexOf("=");
    if (idx === -1) attributes[part.toLowerCase()] = true;
    else attributes[part.slice(0, idx).toLowerCase()] = part.slice(idx + 1);
  }
  return {
    name: pair.slice(0, eq),
    value: decodeURIComponent(pair.slice(eq + 1)),
    attributes,
    raw,
  };
}

export function getRefreshCookie(
  headers: Record<string, unknown>,
): ParsedCookie {
  const header = headers["set-cookie"];
  const list = Array.isArray(header) ? header : [String(header)];
  const found = list
    .map(parseSetCookie)
    .find((c) => c.name === "refresh_token");
  if (!found) throw new Error("Set-Cookie refresh_token ausente na resposta");
  return found;
}

export async function login(
  app: FastifyInstance,
  overrides: { username?: string; password?: string; ip?: string } = {},
) {
  return app.inject({
    method: "POST",
    url: "/api/auth/login",
    remoteAddress: overrides.ip,
    payload: {
      username: overrides.username ?? ADMIN_USERNAME,
      password: overrides.password ?? ADMIN_PASSWORD,
    },
  });
}

/** Faz login válido e devolve o valor do cookie de refresh e o access token. */
export async function loginOk(app: FastifyInstance) {
  const res = await login(app);
  const body = res.json() as { accessToken: string; expiresIn: number };
  return {
    accessToken: body.accessToken,
    refreshToken: getRefreshCookie(res.headers).value,
  };
}

export function refresh(
  app: FastifyInstance,
  refreshToken?: string,
  ip?: string,
) {
  return app.inject({
    method: "POST",
    url: "/api/auth/refresh",
    remoteAddress: ip,
    cookies: refreshToken ? { refresh_token: refreshToken } : undefined,
  });
}

export function logout(
  app: FastifyInstance,
  refreshToken?: string,
  ip?: string,
) {
  return app.inject({
    method: "POST",
    url: "/api/auth/logout",
    remoteAddress: ip,
    cookies: refreshToken ? { refresh_token: refreshToken } : undefined,
  });
}
