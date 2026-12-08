import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import {
  buildAuthApp,
  login,
  loginOk,
  logout,
  refresh,
} from "./helpers/authTestUtils";

// P1 — rate-limiting: limite estrito do login (5/min) e de refresh/logout (30/min) por IP.

describe("rate limit de /api/auth/*", () => {
  let app: FastifyInstance;
  let compareSpy: jest.SpyInstance;

  beforeEach(async () => {
    ({ app } = await buildAuthApp({ withCors: true }));
    compareSpy = jest.spyOn(bcrypt, "compare");
  });
  afterEach(async () => {
    compareSpy.mockRestore();
    await app.close();
  });

  describe("login (5/min por IP)", () => {
    it("deve devolver 429 na 6ª tentativa dentro de um minuto", async () => {
      for (let i = 0; i < 5; i++) {
        const res = await login(app, { password: "errada" });
        expect(res.statusCode).toBe(401);
      }

      const blocked = await login(app, { password: "errada" });

      expect(blocked.statusCode).toBe(429);
      const body = blocked.json();
      expect(body.status).toBe(429);
      expect(body.error).toBe("Too Many Requests");
      expect(body.message).toBe(
        "Muitas requisições. Aguarde antes de tentar novamente.",
      );
      expect(body).toHaveProperty("retryAfter");
      expect(typeof body.retryAfterMs).toBe("number");
      expect(body.retryAfterMs).toBeGreaterThan(0);
      expect(body.retryAfterMs).toBeLessThanOrEqual(60_000);
      expect(blocked.headers["retry-after"]).toBeDefined();
    });

    it("não deve verificar nenhuma senha na tentativa bloqueada", async () => {
      for (let i = 0; i < 5; i++) await login(app, { password: "errada" });
      compareSpy.mockClear();

      await login(app);

      expect(compareSpy).not.toHaveBeenCalled();
    });

    it("deve bloquear mesmo com a senha correta depois de 5 tentativas", async () => {
      for (let i = 0; i < 5; i++) await login(app, { password: "errada" });

      const res = await login(app);

      expect(res.statusCode).toBe(429);
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("deve contar tentativas válidas e inválidas no mesmo limite", async () => {
      for (let i = 0; i < 5; i++) {
        expect((await login(app)).statusCode).toBe(200);
      }

      expect((await login(app)).statusCode).toBe(429);
    });

    it("deve contar por IP: outro IP não é afetado", async () => {
      for (let i = 0; i < 6; i++) await login(app, { ip: "10.0.0.1" });

      const other = await login(app, { ip: "10.0.0.2" });

      expect(other.statusCode).toBe(200);
    });

    it("não deve contar OPTIONS (preflight CORS) no limite", async () => {
      for (let i = 0; i < 10; i++) {
        const pre = await app.inject({
          method: "OPTIONS",
          url: "/api/auth/login",
          headers: {
            origin: "http://localhost",
            "access-control-request-method": "POST",
          },
        });
        expect(pre.statusCode).toBe(204);
      }

      for (let i = 0; i < 5; i++) {
        expect((await login(app, { password: "errada" })).statusCode).toBe(401);
      }
      expect((await login(app, { password: "errada" })).statusCode).toBe(429);
    });
  });

  describe("refresh e logout (30/min por IP)", () => {
    it("deve devolver 429 no 31º refresh", async () => {
      for (let i = 0; i < 30; i++) {
        expect((await refresh(app)).statusCode).toBe(401);
      }

      const blocked = await refresh(app);

      expect(blocked.statusCode).toBe(429);
      expect(blocked.json().status).toBe(429);
      expect(typeof blocked.json().retryAfterMs).toBe("number");
    });

    it("deve devolver 429 no 31º logout", async () => {
      for (let i = 0; i < 30; i++) {
        expect((await logout(app)).statusCode).toBe(204);
      }

      const blocked = await logout(app);

      expect(blocked.statusCode).toBe(429);
      expect(typeof blocked.json().retryAfterMs).toBe("number");
    });

    it("deve manter contadores independentes por rota", async () => {
      const session = await loginOk(app);
      for (let i = 0; i < 30; i++) await refresh(app);

      expect((await refresh(app)).statusCode).toBe(429);
      expect((await logout(app, session.refreshToken)).statusCode).toBe(204);
      expect((await login(app)).statusCode).toBe(200);
    });

    it("não deve bloquear o login quando só refresh estourou", async () => {
      for (let i = 0; i < 31; i++) await refresh(app);

      const res = await login(app);

      expect(res.statusCode).toBe(200);
    });
  });
});
