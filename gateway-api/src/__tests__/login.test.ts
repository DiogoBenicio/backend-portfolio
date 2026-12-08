import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { logger } from "../utils/logger";
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  buildAuthApp,
  getRefreshCookie,
  login,
  makeConfig,
  parseSetCookie,
} from "./helpers/authTestUtils";

// P0 — admin-auth: Login, Falha de login sem enumeração, Credenciais por ambiente.

const UNAUTHORIZED_BODY = {
  status: 401,
  error: "Unauthorized",
  message: "Usuário ou senha inválidos",
};

const NOT_CONFIGURED_BODY = {
  status: 503,
  error: "Service Unavailable",
  message: "Autenticação não configurada",
};

describe("POST /api/auth/login — credenciais válidas", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    ({ app } = await buildAuthApp());
  });
  afterEach(async () => {
    await app.close();
  });

  it("deve responder 200 com accessToken JWT e expiresIn de 15 minutos", async () => {
    const res = await login(app);

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.expiresIn).toBe(900);
    expect(body.accessToken.split(".")).toHaveLength(3);
    expect(Object.keys(body).sort()).toEqual(["accessToken", "expiresIn"]);
  });

  it("deve definir o cookie refresh_token com os cinco atributos", async () => {
    const res = await login(app);

    const cookie = getRefreshCookie(res.headers);
    expect(cookie.name).toBe("refresh_token");
    expect(cookie.value.length).toBeGreaterThanOrEqual(43); // 32 bytes em base64url
    expect(cookie.attributes["httponly"]).toBe(true);
    expect(cookie.attributes["secure"]).toBe(true);
    expect(String(cookie.attributes["samesite"]).toLowerCase()).toBe("strict");
    expect(cookie.attributes["path"]).toBe("/api/auth");
    expect(cookie.attributes["max-age"]).toBe("604800");
  });

  it("deve responder com Cache-Control no-store", async () => {
    const res = await login(app);

    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("não deve expor o accessToken nem o refresh token em um segundo cabeçalho de cookie legível", async () => {
    const res = await login(app);

    const cookies = ([] as string[]).concat(
      res.headers["set-cookie"] as string | string[],
    );
    expect(cookies).toHaveLength(1);
    expect(parseSetCookie(cookies[0]).name).toBe("refresh_token");
  });

  it("deve emitir refresh tokens diferentes a cada login", async () => {
    const first = getRefreshCookie((await login(app)).headers).value;
    const second = getRefreshCookie((await login(app)).headers).value;

    expect(first).not.toBe(second);
  });
});

describe("POST /api/auth/login — falha sem enumeração", () => {
  let app: FastifyInstance;
  let compareSpy: jest.SpyInstance;

  beforeEach(async () => {
    ({ app } = await buildAuthApp());
    compareSpy = jest.spyOn(bcrypt, "compare");
  });
  afterEach(async () => {
    compareSpy.mockRestore();
    await app.close();
  });

  it("deve responder 401 genérico para senha errada, sem cookie", async () => {
    const res = await login(app, { password: "senha-errada" });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual(UNAUTHORIZED_BODY);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("deve responder 401 com corpo idêntico para usuário inexistente", async () => {
    const wrongPassword = await login(app, { password: "senha-errada" });
    const unknownUser = await login(app, { username: "ninguem" });

    expect(unknownUser.statusCode).toBe(401);
    expect(unknownUser.json()).toEqual(wrongPassword.json());
    expect(unknownUser.headers["set-cookie"]).toBeUndefined();
  });

  it("deve verificar o hash mesmo com usuário inexistente (custo equivalente)", async () => {
    await login(app, { username: "ninguem", password: "qualquer" });

    expect(compareSpy).toHaveBeenCalledTimes(1);
  });

  it("deve verificar o hash uma vez por tentativa com senha errada", async () => {
    await login(app, { password: "senha-errada" });

    expect(compareSpy).toHaveBeenCalledTimes(1);
  });

  it("não deve registrar senha nem hash nos logs quando o login falha", async () => {
    const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
    const info = jest.spyOn(logger, "info").mockImplementation(() => undefined);
    const error = jest
      .spyOn(logger, "error")
      .mockImplementation(() => undefined);
    const config = makeConfig();

    await login(app, { password: "senha-errada-secreta" });

    const logged = JSON.stringify([
      warn.mock.calls,
      info.mock.calls,
      error.mock.calls,
    ]);
    expect(logged).not.toContain("senha-errada-secreta");
    expect(logged).not.toContain(config.adminPasswordHash);
    expect(logged).not.toContain(config.jwtSecret);
    warn.mockRestore();
    info.mockRestore();
    error.mockRestore();
  });
});

describe("POST /api/auth/login — validação do corpo", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    ({ app } = await buildAuthApp());
  });
  afterEach(async () => {
    await app.close();
  });

  it("deve responder 422 no envelope de erro quando falta password", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: ADMIN_USERNAME },
    });

    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.status).toBe(422);
    expect(body.error).toBe("Unprocessable Entity");
    expect(typeof body.message).toBe("string");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("deve responder 422 quando falta username", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { password: ADMIN_PASSWORD },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().status).toBe(422);
  });

  it("deve responder 422 quando password não é string", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: ADMIN_USERNAME, password: 12345 },
    });

    expect(res.statusCode).toBe(422);
  });

  it("deve responder 422 quando não há corpo", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login" });

    expect(res.statusCode).toBe(422);
  });
});

describe("POST /api/auth/login — credenciais de ambiente ausentes ou inválidas", () => {
  it("deve responder 503 'Autenticação não configurada' sem ADMIN_PASSWORD_HASH", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ adminPasswordHash: "" }),
    });

    const res = await login(app);

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual(NOT_CONFIGURED_BODY);
    expect(res.headers["set-cookie"]).toBeUndefined();
    await app.close();
  });

  it("deve responder 503 sem JWT_SECRET", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ jwtSecret: "" }),
    });

    const res = await login(app);

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual(NOT_CONFIGURED_BODY);
    await app.close();
  });

  it("deve responder 503 sem ADMIN_USERNAME", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ adminUsername: "" }),
    });

    const res = await login(app);

    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("deve responder 503 e não emitir token com JWT_SECRET de 31 caracteres", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ jwtSecret: "x".repeat(31) }),
    });

    const res = await login(app);

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual(NOT_CONFIGURED_BODY);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body).not.toContain("accessToken");
    await app.close();
  });

  it("deve aceitar JWT_SECRET de exatamente 32 caracteres", async () => {
    const { app } = await buildAuthApp({
      config: makeConfig({ jwtSecret: "x".repeat(32) }),
    });

    const res = await login(app);

    expect(res.statusCode).toBe(200);
    await app.close();
  });
});
