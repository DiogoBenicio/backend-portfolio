import { isProtected } from "../config/protectedRoutes";

// P0 — tabela de rotas do design (add-admin-auth): negado por padrão para escrita,
// com allowlist de uma rota pública de escrita (POST /api/nps/responses).

describe("isProtected — rotas explicitamente protegidas", () => {
  it.each([
    ["DELETE", "/api/nps/responses/abc-123"],
    ["POST", "/api/weather/refresh"],
    ["POST", "/api/weather/populate"],
  ])("deve proteger %s %s", (method, path) => {
    expect(isProtected(method, path)).toBe(true);
  });
});

describe("isProtected — escrita não prevista é negada por padrão", () => {
  it.each([
    ["PUT", "/api/weather/sensors"],
    ["PATCH", "/api/weather/current"],
    ["DELETE", "/api/weather/history"],
    ["POST", "/api/weather/qualquer-coisa-nova"],
    ["PUT", "/api/nps/responses/abc-123"],
    ["PATCH", "/api/nps/responses/abc-123"],
    ["POST", "/api/nps/summary"],
    ["DELETE", "/api/nps/responses"],
  ])("deve proteger %s %s", (method, path) => {
    expect(isProtected(method, path)).toBe(true);
  });
});

describe("isProtected — rotas públicas", () => {
  it.each([
    ["GET", "/api/weather/current"],
    ["GET", "/api/weather/geocode"],
    ["GET", "/api/weather/current/by-coords"],
    ["GET", "/api/weather/sensors"],
    ["GET", "/api/nps/summary"],
    ["GET", "/api/nps/responses"],
    ["HEAD", "/api/nps/responses"],
    ["OPTIONS", "/api/nps/responses/abc-123"],
    ["OPTIONS", "/api/weather/populate"],
  ])("deve manter %s %s público", (method, path) => {
    expect(isProtected(method, path)).toBe(false);
  });

  it("deve manter a avaliação anônima POST /api/nps/responses pública", () => {
    expect(isProtected("POST", "/api/nps/responses")).toBe(false);
  });

  it.each([
    ["POST", "/api/auth/login"],
    ["POST", "/api/auth/refresh"],
    ["POST", "/api/auth/logout"],
  ])("deve manter %s %s público (a rota decide sozinha)", (method, path) => {
    expect(isProtected(method, path)).toBe(false);
  });

  it.each([
    ["POST", "/health"],
    ["POST", "/api/health"],
    ["POST", "/api/inmet-alerts"],
  ])(
    "não deve proteger %s %s, fora de /api/weather e /api/nps",
    (method, path) => {
      expect(isProtected(method, path)).toBe(false);
    },
  );
});

describe("isProtected — normalização de entrada", () => {
  it("deve ignorar a query string ao decidir", () => {
    expect(
      isProtected("POST", "/api/weather/populate?city=Recife&date=2026-01-01"),
    ).toBe(true);
    expect(isProtected("POST", "/api/nps/responses?x=1")).toBe(false);
  });

  it("deve ignorar barra final", () => {
    expect(isProtected("POST", "/api/weather/refresh/")).toBe(true);
    expect(isProtected("POST", "/api/nps/responses/")).toBe(false);
  });

  it("deve aceitar o método em minúsculas", () => {
    expect(isProtected("delete", "/api/nps/responses/abc-123")).toBe(true);
    expect(isProtected("get", "/api/nps/summary")).toBe(false);
  });

  it("não deve liberar POST em subcaminho de responses (só o caminho exato é público)", () => {
    expect(isProtected("POST", "/api/nps/responses/abc-123")).toBe(true);
    expect(isProtected("POST", "/api/nps/responses/abc-123/extra")).toBe(true);
  });
});
