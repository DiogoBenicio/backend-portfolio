export class RateLimitError extends Error {
  readonly status = 429
  constructor() {
    super('Rate limit exceeded')
    this.name = 'RateLimitError'
  }
}

export const isRateLimitError = (e: unknown): e is RateLimitError => e instanceof RateLimitError

/**
 * Decide se uma resposta HTTP de erro e rate limit do gateway (bloqueia o visitante).
 * - 429 com `retryAfterMs` numerico: formato exclusivo do rate limit do gateway.
 * - 500 com "Muitas requisições": formato legado.
 * Um 429 sem `retryAfterMs` (repassado de provedor externo) NAO e bloqueio.
 */
export function isGatewayRateLimit(status: number | undefined, data: unknown): boolean {
  const body = (data ?? undefined) as { retryAfterMs?: unknown; message?: unknown } | undefined
  if (status === 429) return typeof body?.retryAfterMs === 'number'
  if (status === 500) {
    return typeof body?.message === 'string' && body.message.includes('Muitas requisições')
  }
  return false
}
