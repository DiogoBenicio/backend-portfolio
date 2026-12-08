// Prova do rate limit do gateway. Rode sozinho, com a janela do IP limpa (run.sh espera 70 s antes).
//  Bloco 1: 501 chamadas a /api/weather/cities (limite global de 500/min) -> a 501ª é 429.
//  Bloco 2: após a janela expirar, 61 chamadas a /api/weather/geocode (cota 60/min) -> a 61ª é 429.
//  Bloco 3: contrato do 429 (retry-after, x-ratelimit-*, retryAfterMs no corpo), nos dois 429.
// Termina esperando a janela de cota expirar para que um `load` seguinte comece limpo.
import http from "k6/http";
import { check, sleep } from "k6";
import { BASE_URL, ENDPOINTS, configureStub } from "./lib/common.js";

export const options = {
  vus: 1,
  iterations: 1,
  setupTimeout: "30s",
  thresholds: { checks: ["rate==1"], http_req_failed: ["rate<0.01"] },
};

// 429 é o resultado esperado aqui: não conta como falha de requisição.
const EXPECTED = http.expectedStatuses({ min: 200, max: 399 }, 429);

function hit(path) {
  return http.get(`${BASE_URL}${path}`, {
    responseCallback: EXPECTED,
    tags: { expected_429: "true" },
  });
}

function checkContract(res, label) {
  const body = res.json();
  check(res, {
    [`${label}: status 429`]: (r) => r.status === 429,
    [`${label}: retry-after presente`]: (r) => Number(r.headers["Retry-After"]) > 0,
    [`${label}: x-ratelimit-limit presente`]: (r) => r.headers["X-Ratelimit-Limit"] !== undefined,
    [`${label}: retryAfterMs no corpo`]: () => Number(body.retryAfterMs) > 0,
    [`${label}: corpo do contrato`]: () =>
      body.status === 429 && body.error === "Too Many Requests",
  });
  return Number(body.retryAfterMs);
}

export function setup() {
  configureStub();
}

export default function () {
  // Bloco 1
  const first = [];
  for (let i = 1; i <= 501; i++) first.push(hit(ENDPOINTS.cities).status);
  check(null, {
    "global: 500 primeiras passam": () => first.slice(0, 500).every((s) => s === 200),
    "global: 501ª é 429": () => first[500] === 429,
  });
  const globalRes = hit(ENDPOINTS.cities);
  const globalWaitMs = checkContract(globalRes, "global");

  // Espera a janela global expirar (o bloco 2 não pode falhar por causa do limite global).
  sleep(globalWaitMs / 1000 + 1);

  // Bloco 2
  const quota = [];
  for (let i = 1; i <= 61; i++) quota.push(hit(ENDPOINTS.geocode).status);
  check(null, {
    "cota: 60 primeiras passam": () => quota.slice(0, 60).every((s) => s === 200),
    "cota: 61ª é 429": () => quota[60] === 429,
  });
  const quotaRes = hit(ENDPOINTS.geocode);
  const quotaWaitMs = checkContract(quotaRes, "cota");

  // Deixa a janela de cota expirar para o próximo cenário.
  sleep(quotaWaitMs / 1000 + 1);
}
