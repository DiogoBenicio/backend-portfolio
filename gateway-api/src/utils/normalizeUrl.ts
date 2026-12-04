/**
 * Colapsa barras duplicadas no path (`/api/weather//geocode` -> `/api/weather/geocode`),
 * preservando a query string. Usado em `rewriteUrl` do Fastify para que variações do
 * path não escapem do rate limit por rota nem do roteamento.
 */
export function normalizeUrl(url: string): string {
  const queryStart = url.indexOf("?");
  if (queryStart === -1) return url.replace(/\/{2,}/g, "/");
  return (
    url.slice(0, queryStart).replace(/\/{2,}/g, "/") + url.slice(queryStart)
  );
}
