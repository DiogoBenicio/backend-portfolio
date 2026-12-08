import Fastify from "fastify";
import cors from "@fastify/cors";
import { buildCorsOptions } from "../config/corsConfig";
import { logger } from "../utils/logger";
import {
  ADMIN_PASSWORD,
  buildAuthApp,
  getRefreshCookie,
  loginOk,
  makeConfig,
  refresh,
} from "./helpers/authTestUtils";

// 2.5 — preflight com Authorization e logs sem segredo.

describe("CORS — preflight com Authorization", () => {
  it("deve permitir o header Authorization e credenciais para origem conhecida", async () => {
    const app = Fastify();
    await app.register(cors, buildCorsOptions(["http://localhost"]));
    await app.ready();

    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/nps/responses/abc",
      headers: {
        origin: "http://localhost",
        "access-control-request-method": "DELETE",
        "access-control-request-headers": "authorization,content-type",
      },
    });

    expect(res.statusCode).toBe(204);
    const allowed = String(res.headers["access-control-allow-headers"]);
    expect(allowed.toLowerCase()).toContain("authorization");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    await app.close();
  });
});

describe("logs não registram segredos no fluxo feliz", () => {
  it("login, refresh e reuso não vazam senha, hash, segredo nem tokens", async () => {
    const out: unknown[][] = [];
    const spies = [
      jest.spyOn(logger, "info"),
      jest.spyOn(logger, "warn"),
      jest.spyOn(logger, "error"),
      jest.spyOn(console, "log"),
      jest.spyOn(console, "warn"),
      jest.spyOn(console, "error"),
    ].map((s) =>
      s.mockImplementation((...args: unknown[]) => void out.push(args)),
    );
    const config = makeConfig();
    const { app } = await buildAuthApp({ config });

    const { accessToken, refreshToken } = await loginOk(app);
    const rotated = getRefreshCookie(
      (await refresh(app, refreshToken)).headers,
    ).value;
    await refresh(app, refreshToken); // reuso

    const logged = JSON.stringify(out);
    for (const secret of [
      ADMIN_PASSWORD,
      config.adminPasswordHash,
      config.jwtSecret,
      accessToken,
      refreshToken,
      rotated,
    ]) {
      expect(logged).not.toContain(secret);
    }
    spies.forEach((s) => s.mockRestore());
    await app.close();
  });
});
