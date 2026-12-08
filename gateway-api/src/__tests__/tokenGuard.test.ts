import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { SignJWT } from "jose";
import type { FastifyInstance } from "fastify";
import {
  ADMIN_USERNAME,
  JWT_SECRET,
  MINUTE,
  SECOND,
  buildAuthApp,
  makeClock,
  makeConfig,
  FakeClock,
} from "./helpers/authTestUtils";
import { TokenService } from "../services/TokenService";

// P0 — admin-auth: Rotas protegidas e Validação do access token. Relógio falso injetado.

const ISSUER = "portfolio-gateway";
const DELETE_URL = "/api/nps/responses/abc-123";

const encoder = new TextEncoder();
const secretKey = (secret: string) => encoder.encode(secret);
const seconds = (ms: number) => Math.floor(ms / 1000);

interface ForgeOptions {
  secret?: string;
  issuer?: string;
  subject?: string;
  issuedAtMs: number;
  expiresAtMs: number;
}

async function forgeToken(opts: ForgeOptions): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(opts.issuer ?? ISSUER)
    .setSubject(opts.subject ?? ADMIN_USERNAME)
    .setIssuedAt(seconds(opts.issuedAtMs))
    .setExpirationTime(seconds(opts.expiresAtMs))
    .sign(secretKey(opts.secret ?? JWT_SECRET));
}

const b64url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

describe("authGuard — onRequest nas rotas protegidas", () => {
  let app: FastifyInstance;
  let tokens: TokenService;
  let clock: FakeClock;
  let upstream: MockAdapter;

  beforeEach(async () => {
    upstream = new MockAdapter(axios);
    upstream.onAny().reply(200, { ok: true });
    clock = makeClock();
    ({ app, tokens } = await buildAuthApp({ clock, withProxy: true }));
  });
  afterEach(async () => {
    upstream.restore();
    await app.close();
  });

  const send = (
    method: "DELETE" | "POST" | "PUT" | "GET",
    url: string,
    headers: Record<string, string> = {},
  ) => app.inject({ method, url, headers });

  describe("sem credencial", () => {
    it("deve responder 401 sem Authorization e não chamar a nps-api", async () => {
      const res = await send("DELETE", DELETE_URL);

      expect(res.statusCode).toBe(401);
      expect(res.json().status).toBe(401);
      expect(res.json().error).toBe("Unauthorized");
      expect(upstream.history.delete).toHaveLength(0);
    });

    it("deve responder 401 para POST /api/weather/refresh sem token", async () => {
      const res = await send("POST", "/api/weather/refresh?city=Recife");

      expect(res.statusCode).toBe(401);
      expect(upstream.history.post).toHaveLength(0);
    });

    it("deve responder 401 para POST /api/weather/populate sem token", async () => {
      const res = await send(
        "POST",
        "/api/weather/populate?city=Recife&date=2026-01-01",
      );

      expect(res.statusCode).toBe(401);
      expect(upstream.history.post).toHaveLength(0);
    });

    it("deve responder 401 para escrita não prevista (PUT /api/weather/sensors)", async () => {
      const res = await send("PUT", "/api/weather/sensors");

      expect(res.statusCode).toBe(401);
      expect(upstream.history.put).toHaveLength(0);
    });

    it("deve responder 401 com esquema diferente de Bearer", async () => {
      const res = await send("DELETE", DELETE_URL, {
        authorization: "Basic YWRtaW46c2VuaGE=",
      });

      expect(res.statusCode).toBe(401);
      expect(upstream.history.delete).toHaveLength(0);
    });
  });

  describe("rotas públicas", () => {
    it("deve deixar POST /api/nps/responses anônimo chegar ao upstream", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/nps/responses",
        payload: { score: 9, page: "portfolio" },
      });

      expect(res.statusCode).toBe(200);
      expect(upstream.history.post).toHaveLength(1);
    });

    it("deve deixar GET /api/nps/summary anônimo chegar ao upstream", async () => {
      const res = await send("GET", "/api/nps/summary");

      expect(res.statusCode).toBe(200);
      expect(upstream.history.get).toHaveLength(1);
    });

    it("deve ignorar token inválido numa rota pública", async () => {
      const res = await send("GET", "/api/nps/summary", {
        authorization: "Bearer lixo",
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe("token expirado", () => {
    it("deve responder 401 'Sessão expirada' após 15 minutos", async () => {
      const { accessToken } = await tokens.signAccessToken();
      clock.advance(15 * MINUTE + SECOND);

      const res = await send("DELETE", DELETE_URL, {
        authorization: `Bearer ${accessToken}`,
      });

      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({
        status: 401,
        error: "Unauthorized",
        message: "Sessão expirada",
      });
      expect(upstream.history.delete).toHaveLength(0);
    });

    it("deve aceitar o token um segundo antes de expirar", async () => {
      const { accessToken } = await tokens.signAccessToken();
      clock.advance(15 * MINUTE - SECOND);

      const res = await send("DELETE", DELETE_URL, {
        authorization: `Bearer ${accessToken}`,
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe("token inválido (403)", () => {
    const expectForbidden = async (token: string) => {
      const res = await send("DELETE", DELETE_URL, {
        authorization: `Bearer ${token}`,
      });

      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({
        status: 403,
        error: "Forbidden",
        message: "Token inválido",
      });
      expect(res.body).not.toContain(token);
      expect(res.body).not.toContain(JWT_SECRET);
      expect(res.body.toLowerCase()).not.toContain("signature");
      expect(upstream.history.delete).toHaveLength(0);
    };

    it("deve rejeitar assinatura adulterada", async () => {
      const valid = await forgeToken({
        issuedAtMs: clock.now(),
        expiresAtMs: clock.now() + 15 * MINUTE,
      });
      const foreign = await forgeToken({
        secret: "outro-segredo-com-mais-de-32-caracteres!",
        issuedAtMs: clock.now(),
        expiresAtMs: clock.now() + 15 * MINUTE,
      });
      const [header, payload] = valid.split(".");
      const forgedSignature = foreign.split(".")[2];

      await expectForbidden(`${header}.${payload}.${forgedSignature}`);
    });

    it("deve rejeitar payload alterado com a assinatura original", async () => {
      const valid = await forgeToken({
        issuedAtMs: clock.now(),
        expiresAtMs: clock.now() + 15 * MINUTE,
      });
      const [header, , signature] = valid.split(".");
      const tamperedPayload = b64url({
        iss: ISSUER,
        sub: "outro-usuario",
        exp: seconds(clock.now() + 365 * 24 * 60 * MINUTE),
      });

      await expectForbidden(`${header}.${tamperedPayload}.${signature}`);
    });

    it("deve rejeitar alg none", async () => {
      const token = `${b64url({ alg: "none", typ: "JWT" })}.${b64url({
        iss: ISSUER,
        sub: ADMIN_USERNAME,
        exp: seconds(clock.now() + 15 * MINUTE),
      })}.`;

      await expectForbidden(token);
    });

    it("deve rejeitar outro algoritmo (HS512) mesmo com o segredo correto", async () => {
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS512" })
        .setIssuer(ISSUER)
        .setSubject(ADMIN_USERNAME)
        .setIssuedAt(seconds(clock.now()))
        .setExpirationTime(seconds(clock.now() + 15 * MINUTE))
        .sign(secretKey(JWT_SECRET));

      await expectForbidden(token);
    });

    it("deve rejeitar iss diferente de portfolio-gateway", async () => {
      const token = await forgeToken({
        issuer: "outro-emissor",
        issuedAtMs: clock.now(),
        expiresAtMs: clock.now() + 15 * MINUTE,
      });

      await expectForbidden(token);
    });

    it("deve rejeitar sub diferente do administrador", async () => {
      const token = await forgeToken({
        subject: "intruso",
        issuedAtMs: clock.now(),
        expiresAtMs: clock.now() + 15 * MINUTE,
      });

      await expectForbidden(token);
    });

    it("deve rejeitar token malformado", async () => {
      await expectForbidden("isto-nao-e-um-jwt");
    });

    it("deve rejeitar token sem exp", async () => {
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer(ISSUER)
        .setSubject(ADMIN_USERNAME)
        .sign(secretKey(JWT_SECRET));

      await expectForbidden(token);
    });
  });

  describe("token válido", () => {
    it("deve liberar DELETE /api/nps/responses/:id e repassar ao upstream", async () => {
      const { accessToken } = await tokens.signAccessToken();

      const res = await send("DELETE", DELETE_URL, {
        authorization: `Bearer ${accessToken}`,
      });

      expect(res.statusCode).toBe(200);
      expect(upstream.history.delete).toHaveLength(1);
      expect(upstream.history.delete[0].url).toContain(
        "/nps/responses/abc-123",
      );
    });

    it("deve liberar POST /api/weather/populate com token válido", async () => {
      const { accessToken } = await tokens.signAccessToken();

      const res = await send(
        "POST",
        "/api/weather/populate?city=Recife&date=2026-01-01",
        { authorization: `Bearer ${accessToken}` },
      );

      expect(res.statusCode).toBe(200);
      expect(upstream.history.post).toHaveLength(1);
    });

    it("não deve repassar Authorization nem Cookie ao upstream", async () => {
      const { accessToken } = await tokens.signAccessToken();

      await send("DELETE", DELETE_URL, {
        authorization: `Bearer ${accessToken}`,
        cookie: "refresh_token=abc",
      });

      const forwarded = upstream.history.delete[0].headers ?? {};
      const names = Object.keys(forwarded).map((n) => n.toLowerCase());
      expect(names).not.toContain("authorization");
      expect(names).not.toContain("cookie");
    });

    it("deve emitir token com iss, sub e validade de 15 minutos", async () => {
      const { accessToken, expiresIn } = await tokens.signAccessToken();

      const payload = JSON.parse(
        Buffer.from(accessToken.split(".")[1], "base64url").toString(),
      );
      expect(expiresIn).toBe(900);
      expect(payload.iss).toBe(ISSUER);
      expect(payload.sub).toBe(ADMIN_USERNAME);
      expect(payload.exp - payload.iat).toBe(900);
      expect(payload.iat).toBe(seconds(clock.now()));
    });
  });

  describe("TokenService.verifyAccessToken", () => {
    it("deve classificar token válido, expirado e inválido", async () => {
      const { accessToken } = await tokens.signAccessToken();

      expect(await tokens.verifyAccessToken(accessToken)).toEqual({
        valid: true,
      });
      expect(await tokens.verifyAccessToken("lixo")).toEqual({
        valid: false,
        reason: "invalid",
      });
      clock.advance(16 * MINUTE);
      expect(await tokens.verifyAccessToken(accessToken)).toEqual({
        valid: false,
        reason: "expired",
      });
    });
  });
});

describe("authGuard — autenticação não configurada", () => {
  let upstream: MockAdapter;

  beforeEach(() => {
    upstream = new MockAdapter(axios);
    upstream.onAny().reply(200, { ok: true });
  });
  afterEach(() => {
    upstream.restore();
  });

  it("deve responder 503 na rota protegida e continuar servindo GET público", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ adminPasswordHash: "" }),
      withProxy: true,
    });

    const protectedRes = await app.inject({
      method: "DELETE",
      url: DELETE_URL,
    });
    const publicRes = await app.inject({
      method: "GET",
      url: "/api/nps/summary",
    });

    expect(protectedRes.statusCode).toBe(503);
    expect(protectedRes.json()).toEqual({
      status: 503,
      error: "Service Unavailable",
      message: "Autenticação não configurada",
    });
    expect(upstream.history.delete).toHaveLength(0);
    expect(publicRes.statusCode).toBe(200);
    await app.close();
  });

  it("deve responder 503 mesmo com Bearer quando o segredo é curto", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ jwtSecret: "curto" }),
      withProxy: true,
    });

    const res = await app.inject({
      method: "DELETE",
      url: DELETE_URL,
      headers: { authorization: "Bearer qualquer" },
    });

    expect(res.statusCode).toBe(503);
    await app.close();
  });
});
