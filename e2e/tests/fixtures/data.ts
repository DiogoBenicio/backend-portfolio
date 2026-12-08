/** Valores do stub WireMock (e2e/wiremock/mappings) que os testes conferem. */
export const RECIFE = {
  query: "Recife",
  heading: "Recife, BR",
  temperature: "28",
  feelsLike: "Sensação 31°C",
  humidity: "74%",
  wind: "20 km/h E",
  pressure: "1012 hPa",
};

export const SAO_PAULO = { heading: "São Paulo, BR" };

let seq = 0;
/** Nome único por execução e por chamada, para localizar o que o teste criou. */
export function uniqueName(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export const ADMIN = {
  username: process.env.E2E_ADMIN_USERNAME ?? "e2e-admin",
  // Credencial descartável da stack de e2e (docker-compose.e2e.yml); nunca a de produção.
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-Admin-Pass-2026",
};
