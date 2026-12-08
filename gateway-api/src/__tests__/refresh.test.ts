import { createHash } from "crypto";
import type { FastifyInstance } from "fastify";
import { logger } from "../utils/logger";
import { TokenService } from "../services/TokenService";
import {
  ADMIN_USERNAME,
  DAY,
  JWT_SECRET,
  SECOND,
  buildAuthApp,
  getRefreshCookie,
  login,
  loginOk,
  logout,
  makeClock,
  refresh,
  FakeClock,
} from "./helpers/authTestUtils";

// P0 — admin-auth: Refresh com rotação, Detecção de reuso, Logout, Estado em memória.

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const makeTokenService = (clock: FakeClock, maxFamilies?: number) =>
  new TokenService({
    secret: JWT_SECRET,
    adminUsername: ADMIN_USERNAME,
    now: clock.now,
    maxFamilies,
  });

describe("TokenService — refresh token opaco", () => {
  let clock: FakeClock;
  let service: TokenService;

  beforeEach(() => {
    clock = makeClock();
    service = makeTokenService(clock);
  });

  it("deve gerar token opaco de 32 bytes em base64url", () => {
    const token = service.issueRefreshToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("deve rotacionar e devolver um token diferente", () => {
    const first = service.issueRefreshToken();

    const result = service.rotateRefreshToken(first);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.refreshToken).not.toBe(first);
  });

  it("deve rejeitar token desconhecido e ausente", () => {
    expect(service.rotateRefreshToken("nunca-emitido")).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(service.rotateRefreshToken(undefined)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("deve tratar token já rotacionado como reuso e revogar a família", () => {
    const first = service.issueRefreshToken();
    const rotated = service.rotateRefreshToken(first);
    const newest = rotated.ok ? rotated.refreshToken : "";

    expect(service.rotateRefreshToken(first)).toEqual({
      ok: false,
      reason: "reuse",
    });
    expect(service.rotateRefreshToken(newest).ok).toBe(false);
  });

  it("deve expirar o refresh token após 7 dias", () => {
    const token = service.issueRefreshToken();
    clock.advance(7 * DAY + SECOND);

    expect(service.rotateRefreshToken(token)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("deve aceitar o refresh token um segundo antes dos 7 dias", () => {
    const token = service.issueRefreshToken();
    clock.advance(7 * DAY - SECOND);

    expect(service.rotateRefreshToken(token).ok).toBe(true);
  });

  it("deve manter a expiração absoluta: rotacionar no dia 6 não estende além do dia 7", () => {
    const first = service.issueRefreshToken();
    const issuedAt = clock.now();

    clock.advance(6 * DAY);
    const rotated = service.rotateRefreshToken(first);
    expect(rotated.ok).toBe(true);
    const second = rotated.ok ? rotated.refreshToken : "";
    expect(service.getState().families[0].expiresAt).toBe(issuedAt + 7 * DAY);

    clock.advance(1 * DAY + SECOND);
    expect(service.rotateRefreshToken(second)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("deve revogar a família por revokeRefreshToken, de forma idempotente", () => {
    const token = service.issueRefreshToken();

    service.revokeRefreshToken(token);
    service.revokeRefreshToken(token);
    service.revokeRefreshToken(undefined);
    service.revokeRefreshToken("lixo");

    expect(service.rotateRefreshToken(token).ok).toBe(false);
  });

  it("deve manter no máximo 5 famílias e descartar a mais antiga", () => {
    const tokens = Array.from({ length: 6 }, () => {
      clock.advance(SECOND);
      return service.issueRefreshToken();
    });

    expect(service.getState().families).toHaveLength(5);
    expect(service.rotateRefreshToken(tokens[0]).ok).toBe(false);
    expect(service.rotateRefreshToken(tokens[1]).ok).toBe(true);
    expect(service.rotateRefreshToken(tokens[5]).ok).toBe(true);
  });

  it("deve respeitar maxFamilies configurado", () => {
    const small = makeTokenService(clock, 2);
    const a = small.issueRefreshToken();
    clock.advance(SECOND);
    small.issueRefreshToken();
    clock.advance(SECOND);
    small.issueRefreshToken();

    expect(small.getState().families).toHaveLength(2);
    expect(small.rotateRefreshToken(a).ok).toBe(false);
  });

  it("deve varrer famílias expiradas ao rotacionar", () => {
    service.issueRefreshToken();
    clock.advance(7 * DAY + SECOND);
    const fresh = service.issueRefreshToken();

    service.rotateRefreshToken(fresh);

    expect(service.getState().families).toHaveLength(1);
  });

  it("deve guardar somente o hash SHA-256 e nunca o token em claro", () => {
    const first = service.issueRefreshToken();
    const rotated = service.rotateRefreshToken(first);
    const second = rotated.ok ? rotated.refreshToken : "";

    const state = service.getState();
    const dump = JSON.stringify(state);

    expect(dump).not.toContain(first);
    expect(dump).not.toContain(second);
    expect(state.families).toHaveLength(1);
    expect(state.families[0].currentHash).toBe(sha256(second));
    expect(state.families[0].usedHashes).toEqual([sha256(first)]);
    expect(state.families[0].expiresAt).toBe(clock.now() + 7 * DAY);
  });
});

describe("POST /api/auth/refresh", () => {
  let app: FastifyInstance;
  let tokens: TokenService;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = makeClock();
    ({ app, tokens } = await buildAuthApp({ clock }));
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it("deve rotacionar: 200, novo access token e cookie diferente", async () => {
    const { refreshToken } = await loginOk(app);

    const res = await refresh(app, refreshToken);

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.expiresIn).toBe(900);
    expect(await tokens.verifyAccessToken(body.accessToken)).toEqual({
      valid: true,
    });
    const cookie = getRefreshCookie(res.headers);
    expect(cookie.value).not.toBe(refreshToken);
    expect(cookie.attributes["httponly"]).toBe(true);
    expect(cookie.attributes["secure"]).toBe(true);
    expect(String(cookie.attributes["samesite"]).toLowerCase()).toBe("strict");
    expect(cookie.attributes["path"]).toBe("/api/auth");
    expect(cookie.attributes["max-age"]).toBe("604800");
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("deve invalidar o cookie anterior depois da rotação", async () => {
    const { refreshToken } = await loginOk(app);
    await refresh(app, refreshToken);

    const reused = await refresh(app, refreshToken);

    expect(reused.statusCode).toBe(401);
  });

  it("deve aceitar o cookie novo na rotação seguinte", async () => {
    const { refreshToken } = await loginOk(app);
    const second = getRefreshCookie(
      (await refresh(app, refreshToken)).headers,
    ).value;

    const res = await refresh(app, second);

    expect(res.statusCode).toBe(200);
  });

  it("deve responder 401 sem cookie e limpar o cookie", async () => {
    const res = await refresh(app);

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({
      status: 401,
      error: "Unauthorized",
      message: "Sessão expirada",
    });
    const cleared = getRefreshCookie(res.headers);
    expect(cleared.value).toBe("");
    expect(cleared.attributes["path"]).toBe("/api/auth");
    expect(cleared.raw).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
  });

  it("deve responder 401 com cookie desconhecido e limpar o cookie", async () => {
    const res = await refresh(app, "cookie-que-nunca-existiu");

    expect(res.statusCode).toBe(401);
    expect(getRefreshCookie(res.headers).value).toBe("");
  });

  it("deve responder 401 com cookie expirado (7 dias)", async () => {
    const { refreshToken } = await loginOk(app);
    clock.advance(7 * DAY + SECOND);

    const res = await refresh(app, refreshToken);

    expect(res.statusCode).toBe(401);
    expect(getRefreshCookie(res.headers).value).toBe("");
  });

  it("deve responder 401 após reinício do gateway (estado novo, mesmo segredo)", async () => {
    const { refreshToken } = await loginOk(app);
    await app.close();

    ({ app } = await buildAuthApp({ clock }));
    const res = await refresh(app, refreshToken);

    expect(res.statusCode).toBe(401);
  });

  it("deve ignorar o refresh token enviado no corpo ou na query (só cookie vale)", async () => {
    const { refreshToken } = await loginOk(app);

    const res = await app.inject({
      method: "POST",
      url: `/api/auth/refresh?refresh_token=${refreshToken}`,
      payload: { refresh_token: refreshToken },
    });

    expect(res.statusCode).toBe(401);
  });
});

describe("Detecção de reuso do refresh token", () => {
  let app: FastifyInstance;
  let tokens: TokenService;

  beforeEach(async () => {
    ({ app, tokens } = await buildAuthApp());
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it("deve revogar a família inteira quando o token antigo é reapresentado", async () => {
    const { refreshToken: original } = await loginOk(app);
    const newest = getRefreshCookie(
      (await refresh(app, original)).headers,
    ).value;

    const reuse = await refresh(app, original);
    const afterTheft = await refresh(app, newest);

    expect(reuse.statusCode).toBe(401);
    expect(afterTheft.statusCode).toBe(401);
  });

  it("não deve afetar outra família (outro login)", async () => {
    const { refreshToken: a } = await loginOk(app);
    const { refreshToken: b } = await loginOk(app);
    await refresh(app, a);
    await refresh(app, a); // reuso: revoga só a família de "a"

    const res = await refresh(app, b);

    expect(res.statusCode).toBe(200);
  });

  it("deve registrar o evento em log sem o valor do token", async () => {
    const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
    const error = jest
      .spyOn(logger, "error")
      .mockImplementation(() => undefined);
    const info = jest.spyOn(logger, "info").mockImplementation(() => undefined);
    const { refreshToken: original } = await loginOk(app);
    const newest = getRefreshCookie(
      (await refresh(app, original)).headers,
    ).value;

    await refresh(app, original);

    const logged = JSON.stringify([
      warn.mock.calls,
      error.mock.calls,
      info.mock.calls,
    ]);
    expect(warn.mock.calls.length + error.mock.calls.length).toBeGreaterThan(0);
    expect(logged).not.toContain(original);
    expect(logged).not.toContain(newest);
    expect(logged).not.toContain(sha256(original));
    expect(tokens.getState().families).toHaveLength(0);
  });
});

describe("POST /api/auth/logout", () => {
  let app: FastifyInstance;
  let tokens: TokenService;

  beforeEach(async () => {
    ({ app, tokens } = await buildAuthApp());
  });
  afterEach(async () => {
    await app.close();
  });

  it("deve responder 204, expirar o cookie e revogar a família", async () => {
    const { refreshToken } = await loginOk(app);

    const res = await logout(app, refreshToken);

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
    const cleared = getRefreshCookie(res.headers);
    expect(cleared.value).toBe("");
    expect(cleared.attributes["path"]).toBe("/api/auth");
    expect(cleared.raw).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
    expect(tokens.getState().families).toHaveLength(0);
  });

  it("deve fazer o refresh com o cookie antigo responder 401 depois do logout", async () => {
    const { refreshToken } = await loginOk(app);
    await logout(app, refreshToken);

    const res = await refresh(app, refreshToken);

    expect(res.statusCode).toBe(401);
  });

  it("deve responder 204 sem cookie", async () => {
    const res = await logout(app);

    expect(res.statusCode).toBe(204);
  });

  it("deve responder 204 com cookie inválido", async () => {
    const res = await logout(app, "cookie-invalido");

    expect(res.statusCode).toBe(204);
  });

  it("deve responder 204 no segundo logout com o mesmo cookie", async () => {
    const { refreshToken } = await loginOk(app);
    await logout(app, refreshToken);

    const res = await logout(app, refreshToken);

    expect(res.statusCode).toBe(204);
  });

  it("não deve revogar outras sessões do administrador", async () => {
    const { refreshToken: a } = await loginOk(app);
    const { refreshToken: b } = await loginOk(app);
    await logout(app, a);

    const res = await refresh(app, b);

    expect(res.statusCode).toBe(200);
  });
});

describe("Estado de revogação em memória", () => {
  let app: FastifyInstance;
  let tokens: TokenService;

  beforeEach(async () => {
    ({ app, tokens } = await buildAuthApp());
  });
  afterEach(async () => {
    await app.close();
  });

  it("deve conter apenas hashes depois de login e refresh via HTTP", async () => {
    const { refreshToken } = await loginOk(app);
    const rotated = getRefreshCookie(
      (await refresh(app, refreshToken)).headers,
    ).value;

    const dump = JSON.stringify(tokens.getState());

    expect(dump).not.toContain(refreshToken);
    expect(dump).not.toContain(rotated);
    expect(dump).toContain(sha256(rotated));
    expect(dump).toContain(sha256(refreshToken));
  });

  it("deve limitar a 5 famílias após 6 logins e invalidar o mais antigo", async () => {
    // IPs distintos: o rate limit do login (5/min por IP) impediria 6 logins do mesmo IP
    const loginFrom = async (n: number) =>
      getRefreshCookie((await login(app, { ip: `10.0.1.${n}` })).headers).value;
    const first = await loginFrom(1);
    for (let n = 2; n <= 6; n++) await loginFrom(n);

    expect(tokens.getState().families).toHaveLength(5);
    expect((await refresh(app, first)).statusCode).toBe(401);
  });

  it("deve criar uma família nova por login válido e nenhuma em login inválido", async () => {
    await login(app, { password: "errada" });
    expect(tokens.getState().families).toHaveLength(0);

    await login(app);
    expect(tokens.getState().families).toHaveLength(1);
  });
});
