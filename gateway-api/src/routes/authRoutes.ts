import { createHash, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import cookie from "@fastify/cookie";
import { FastifyInstance, FastifyReply } from "fastify";
import { AuthConfig, isAuthConfigured } from "../config/authConfig";
import { REFRESH_TOKEN_TTL_MS, TokenService } from "../services/TokenService";
import { logger } from "../utils/logger";

export interface AuthRoutesDeps {
  config: AuthConfig;
  tokenService: TokenService;
}

const COOKIE_NAME = "refresh_token";
const MAX_FIELD_LENGTH = 256;

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: "/api/auth",
};

const rateLimitFor = (max: number) => ({
  config: { rateLimit: { max, timeWindow: "1 minute" } },
});

const digest = (value: string) => createHash("sha256").update(value).digest();

function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

function notConfigured(reply: FastifyReply) {
  return reply.status(503).send({
    status: 503,
    error: "Service Unavailable",
    message: "Autenticação não configurada",
  });
}

function sessionExpired(reply: FastifyReply) {
  return reply.status(401).send({
    status: 401,
    error: "Unauthorized",
    message: "Sessão expirada",
  });
}

export async function registerAuthRoutes(
  server: FastifyInstance,
  { config, tokenService }: AuthRoutesDeps,
): Promise<void> {
  await server.register(cookie);
  const configured = isAuthConfigured(config);

  const setRefreshCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie(COOKIE_NAME, token, {
      ...COOKIE_OPTIONS,
      maxAge: REFRESH_TOKEN_TTL_MS / 1000,
    });

  server.post(
    "/api/auth/login",
    { ...rateLimitFor(5), bodyLimit: 4096 },
    async (request, reply) => {
      reply.header("cache-control", "no-store");
      if (!configured) return notConfigured(reply);

      const body = request.body as
        { username?: unknown; password?: unknown } | null | undefined;
      const username = body?.username;
      const password = body?.password;
      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        username.length === 0 ||
        password.length === 0 ||
        username.length > MAX_FIELD_LENGTH ||
        password.length > MAX_FIELD_LENGTH
      ) {
        return reply.status(422).send({
          status: 422,
          error: "Unprocessable Entity",
          message: "Informe username e password (texto, até 256 caracteres)",
        });
      }

      // Custo constante: sempre verifica o hash, mesmo com usuário inexistente.
      const usernameOk = safeEqual(username, config.adminUsername);
      let passwordOk = false;
      try {
        passwordOk = await bcrypt.compare(password, config.adminPasswordHash);
      } catch {
        passwordOk = false;
      }

      if (!usernameOk || !passwordOk) {
        logger.warn(`Login falhou  [ip=${request.ip}]`);
        return reply.status(401).send({
          status: 401,
          error: "Unauthorized",
          message: "Usuário ou senha inválidos",
        });
      }

      const { accessToken, expiresIn } = await tokenService.signAccessToken();
      setRefreshCookie(reply, tokenService.issueRefreshToken());
      return reply.status(200).send({ accessToken, expiresIn });
    },
  );

  server.post("/api/auth/refresh", rateLimitFor(30), async (request, reply) => {
    reply.header("cache-control", "no-store");
    if (!configured) return notConfigured(reply);

    // Só o cookie vale; corpo e query são ignorados.
    const result = tokenService.rotateRefreshToken(
      request.cookies[COOKIE_NAME],
    );
    if (!result.ok) {
      if (result.reason === "reuse") {
        logger.warn(
          `Refresh: reuso de token detectado, família revogada  [ip=${request.ip}]`,
        );
      }
      reply.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
      return sessionExpired(reply);
    }

    const { accessToken, expiresIn } = await tokenService.signAccessToken();
    setRefreshCookie(reply, result.refreshToken);
    return reply.status(200).send({ accessToken, expiresIn });
  });

  server.post("/api/auth/logout", rateLimitFor(30), async (request, reply) => {
    reply.header("cache-control", "no-store");
    tokenService.revokeRefreshToken(request.cookies[COOKIE_NAME]);
    reply.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    return reply.status(204).send();
  });
}
