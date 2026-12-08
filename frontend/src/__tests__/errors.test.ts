import { describe, it, expect } from 'vitest'
import { RateLimitError, isRateLimitError, isGatewayRateLimit } from '@/lib/errors'

describe('RateLimitError', () => {
  it('deve ter status 429', () => {
    expect(new RateLimitError().status).toBe(429)
  })

  it('deve ter name RateLimitError', () => {
    expect(new RateLimitError().name).toBe('RateLimitError')
  })

  it('deve ser instância de Error', () => {
    expect(new RateLimitError()).toBeInstanceOf(Error)
  })

  it('deve ter mensagem correta', () => {
    expect(new RateLimitError().message).toBe('Rate limit exceeded')
  })
})

describe('isRateLimitError', () => {
  it('deve retornar true para RateLimitError', () => {
    expect(isRateLimitError(new RateLimitError())).toBe(true)
  })

  it('deve retornar false para Error genérico', () => {
    expect(isRateLimitError(new Error('outro'))).toBe(false)
  })

  it('deve retornar false para string', () => {
    expect(isRateLimitError('erro')).toBe(false)
  })

  it('deve retornar false para null', () => {
    expect(isRateLimitError(null)).toBe(false)
  })

  it('deve retornar false para objeto simples', () => {
    expect(isRateLimitError({ status: 429 })).toBe(false)
  })
})

describe('isGatewayRateLimit', () => {
  it('429 com retryAfterMs numerico e rate limit do gateway', () => {
    expect(isGatewayRateLimit(429, { retryAfterMs: 1000 })).toBe(true)
  })

  it('429 sem retryAfterMs (provedor) nao e rate limit', () => {
    expect(isGatewayRateLimit(429, { status: 429, error: 'Too Many Requests' })).toBe(false)
    expect(isGatewayRateLimit(429, undefined)).toBe(false)
    expect(isGatewayRateLimit(429, { retryAfterMs: '1000' })).toBe(false)
  })

  it('500 legado com "Muitas requisições" e rate limit', () => {
    expect(isGatewayRateLimit(500, { message: 'Muitas requisições' })).toBe(true)
  })

  it('500 comum e outros status nao sao rate limit', () => {
    expect(isGatewayRateLimit(500, { message: 'Erro interno' })).toBe(false)
    expect(isGatewayRateLimit(404, { retryAfterMs: 1000 })).toBe(false)
    expect(isGatewayRateLimit(undefined, undefined)).toBe(false)
  })
})

describe('isGatewayRateLimit em /api/auth/*', () => {
  const body = { retryAfterMs: 1000 }

  it('não deve tratar 429 de rotas de auth como bloqueio global', () => {
    expect(isGatewayRateLimit(429, body, '/auth/login')).toBe(false)
    expect(isGatewayRateLimit(429, body, '/api/auth/refresh')).toBe(false)
  })

  it('deve manter o bloqueio para as demais rotas', () => {
    expect(isGatewayRateLimit(429, body, '/current')).toBe(true)
    expect(isGatewayRateLimit(429, body, '/authors')).toBe(true)
  })
})
