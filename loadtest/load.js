// Carga de leitura com taxa constante ABAIXO dos limites do gateway (500/min globais, 300/min NPS,
// 60/min nas rotas de cota da OpenWeather), porque o limite é por IP e o k6 sai de um IP só:
//   by-coords 0,5 req/s (30/min, cota 60)  + cities 2,5 req/s (150/min) + nps summary 3 req/s (180/min)
//   = 360/min (< 500). O teto medido é, portanto, o do gateway por IP, como para um visitante real.
import { ENDPOINTS, configureStub, get, ok200 } from "./lib/common.js";

const DURATION = __ENV.DURATION || "2m";
const P95_CACHED = Number(__ENV.P95_MS || 300);
const P95_DB = Number(__ENV.P95_DB_MS || 500);

function scenario(exec, rate, timeUnit, vus) {
  return {
    executor: "constant-arrival-rate",
    exec,
    rate,
    timeUnit,
    duration: DURATION,
    preAllocatedVUs: vus,
    maxVUs: vus * 4,
  };
}

export const options = {
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  scenarios: {
    weather_cached: scenario("weatherCached", 1, "2s", 2),
    cities_db: scenario("citiesDb", 5, "2s", 2),
    nps_summary_db: scenario("npsSummary", 3, "1s", 3),
  },
  thresholds: {
    "http_req_duration{kind:cached_read}": [`p(95)<${P95_CACHED}`],
    "http_req_duration{kind:db_read}": [`p(95)<${P95_DB}`],
    http_req_failed: ["rate<0.01"],
    checks: ["rate>0.99"],
  },
};

export function setup() {
  configureStub();
  // Aquece o TtlCache: a 1ª chamada de by-coords vai ao stub (com atraso), as demais não.
  ok200(get(ENDPOINTS.byCoords), "warmup by-coords");
}

export function weatherCached() {
  ok200(get(ENDPOINTS.byCoords, { kind: "cached_read" }), "by-coords");
}

export function citiesDb() {
  ok200(get(ENDPOINTS.cities, { kind: "db_read" }), "cities");
}

export function npsSummary() {
  ok200(get(ENDPOINTS.npsSummary, { kind: "db_read" }), "nps summary");
}
