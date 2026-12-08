// Smoke: a stack responde. Local: 1 VU, 5 iterações. Remoto (REMOTE=1, só com a flag explícita do
// run.sh): 1 requisição por segundo durante 30 s, sem setup no stub.
import { sleep } from "k6";
import { ENDPOINTS, configureStub, get, ok200 } from "./lib/common.js";

const REMOTE = __ENV.REMOTE === "1";
const PATHS = [ENDPOINTS.health, ENDPOINTS.byCoords, ENDPOINTS.npsSummary];

export const options = REMOTE
  ? {
      scenarios: {
        remote_smoke: {
          executor: "constant-arrival-rate",
          rate: 1,
          timeUnit: "1s",
          duration: "30s",
          preAllocatedVUs: 1,
          maxVUs: 1,
        },
      },
      thresholds: { http_req_failed: ["rate<0.01"], checks: ["rate>0.99"] },
    }
  : {
      vus: 1,
      iterations: 5,
      thresholds: { http_req_failed: ["rate<0.01"], checks: ["rate>0.99"] },
    };

export function setup() {
  if (!REMOTE) configureStub();
}

export default function () {
  if (REMOTE) {
    // Exatamente 1 requisição por iteração (= 1 req/s).
    const path = PATHS[__ITER % PATHS.length];
    ok200(get(path), path);
    return;
  }
  ok200(get(ENDPOINTS.health), "health");
  const w = get(ENDPOINTS.byCoords);
  ok200(w, "by-coords");
  ok200(get(ENDPOINTS.cities), "cities");
  const n = get(ENDPOINTS.npsSummary);
  ok200(n, "nps summary");
  sleep(0.2);
}
