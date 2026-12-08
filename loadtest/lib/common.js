import http from "k6/http";
import { check } from "k6";

export const BASE_URL = (__ENV.BASE_URL || "http://nginx").replace(/\/$/, "");
export const STUB_ADMIN_URL = __ENV.STUB_ADMIN_URL || "";
export const STUB_DELAY_MS = Number(__ENV.STUB_DELAY_MS || 50);

// Coordenadas fixas: a weather-api guarda o resultado de /current/by-coords num TtlCache de
// 10 min por célula de 2 casas decimais, então só a 1ª chamada chega ao stub.
export const COORDS = "lat=-23.55&lon=-46.63";

export const ENDPOINTS = {
  health: "/api/health",
  byCoords: `/api/weather/current/by-coords?${COORDS}`,
  cities: "/api/weather/cities",
  npsSummary: "/api/nps/summary",
  geocode: "/api/weather/geocode?q=Recife",
};

export function get(path, tags) {
  return http.get(`${BASE_URL}${path}`, { tags });
}

export function ok200(res, name) {
  return check(res, { [`${name} 200`]: (r) => r.status === 200 });
}

// Aplica o atraso do provedor (padrão 50 ms) no stub. Só no ambiente local/CI (STUB_ADMIN_URL
// definida); em alvo remoto nunca é chamado.
export function configureStub() {
  if (!STUB_ADMIN_URL) return;
  const res = http.post(
    `${STUB_ADMIN_URL}/settings`,
    JSON.stringify({ fixedDelay: STUB_DELAY_MS }),
    { headers: { "Content-Type": "application/json" } },
  );
  check(res, { "stub configurado": (r) => r.status === 200 });
}
