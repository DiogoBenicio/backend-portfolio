jest.mock("../config/env", () => ({
  env: {
    jwtSecret: "test-secret",
    jwtExpiresIn: "2h",
    port: 4000,
    weatherApiUrl: "http://weather-api:8080",
    npsApiUrl: "http://nps-api:3001",
  },
}));

jest.mock("../services/ProxyService", () => ({
  proxyService: {
    forward: jest.fn().mockResolvedValue({
      status: 200,
      headers: {},
      data: { ok: true },
    }),
  },
}));

import Fastify, { FastifyInstance } from "fastify";
import rateLimit from "@fastify/rate-limit";
import { registerProxyRoutes } from "../routes/proxyRoutes";
import { normalizeUrl } from "../utils/normalizeUrl";

const QUOTA_URLS = [
  "/api/weather/current/by-coords?lat=1&lon=2",
  "/api/weather/geocode?q=sao",
  "/api/weather/geocode/reverse?lat=1&lon=2",
];

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    ignoreTrailingSlash: true,
    rewriteUrl: (req) => normalizeUrl(req.url ?? "/"),
  });
  await app.register(rateLimit, {
    global: true,
    max: 500,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
  });
  registerProxyRoutes(app);
  await app.ready();
  return app;
}

describe("QUOTA_RATE_LIMIT (60/min compartilhado)", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it("deve devolver 429 na 61ª chamada somada entre as três rotas", async () => {
    for (let i = 0; i < 60; i++) {
      const res = await app.inject({
        method: "GET",
        url: QUOTA_URLS[i % QUOTA_URLS.length],
      });
      expect(res.statusCode).toBe(200);
    }

    const blocked = await app.inject({
      method: "GET",
      url: QUOTA_URLS[0],
    });
    expect(blocked.statusCode).toBe(429);
    const body = blocked.json();
    expect(body.status).toBe(429);
    expect(body.error).toBe("Too Many Requests");
    expect(body).toHaveProperty("retryAfter");
    expect(body).toHaveProperty("retryAfterMs");
  });

  it("não deve consumir o limite com OPTIONS", async () => {
    for (let i = 0; i < 70; i++) {
      await app.inject({ method: "OPTIONS", url: QUOTA_URLS[i % 3] });
    }
    const res = await app.inject({ method: "GET", url: QUOTA_URLS[1] });
    expect(res.statusCode).toBe(200);
  });

  it("barras duplicadas no path contam no mesmo limite de 60/min", async () => {
    const variants = [
      "/api/weather//geocode?q=sao",
      "//api//weather/current//by-coords?lat=1&lon=2",
      "/api/weather//geocode/reverse?lat=1&lon=2",
    ];
    for (let i = 0; i < 60; i++) {
      const res = await app.inject({
        method: "GET",
        url: variants[i % variants.length],
      });
      expect(res.statusCode).toBe(200);
    }
    const blocked = await app.inject({
      method: "GET",
      url: "/api/weather//geocode?q=sao",
    });
    expect(blocked.statusCode).toBe(429);
  });
});

describe("normalizeUrl", () => {
  it("colapsa barras só no path e preserva a query", () => {
    expect(normalizeUrl("/api//weather///geocode?q=a//b")).toBe(
      "/api/weather/geocode?q=a//b",
    );
    expect(normalizeUrl("/api/health")).toBe("/api/health");
  });
});
