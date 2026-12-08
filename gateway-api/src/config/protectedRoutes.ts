// Decisão de autorização em função pura (método + caminho público /api/...).
// O caminho visto no onRequest é o público: o rewrite para o upstream
// (PATH_REWRITES) só acontece depois, dentro do proxyHandler.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Prefixos em que toda escrita exige token, salvo a allowlist abaixo.
const GUARDED_PREFIXES = ["/api/weather", "/api/nps"];

// Únicas escritas públicas (caminho exato).
const PUBLIC_WRITES = new Set(["POST /api/nps/responses"]);

function normalizePath(path: string): string {
  const withoutQuery = path.split(/[?#]/, 1)[0];
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
}

export function isProtected(method: string, path: string): boolean {
  const verb = method.toUpperCase();
  if (SAFE_METHODS.has(verb)) return false;

  const clean = normalizePath(path);
  const guarded = GUARDED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
  if (!guarded) return false;

  return !PUBLIC_WRITES.has(`${verb} ${clean}`);
}
