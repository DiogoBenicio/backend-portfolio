import { describe, it, expect } from 'vitest'
import { shouldShowError } from '@/lib/utils/queryState'
import { RateLimitError } from '@/lib/errors'

describe('shouldShowError (erro não esconde dado já carregado)', () => {
  it('mostra o erro quando há erro e não há dado', () => {
    expect(shouldShowError(new Error('falhou'), undefined)).toBe(true)
  })

  it('mantém o dado válido quando um refetch falha depois de um sucesso', () => {
    expect(shouldShowError(new Error('falhou'), { npsScore: 50 })).toBe(false)
  })

  it('não mostra erro quando não há erro', () => {
    expect(shouldShowError(null, undefined)).toBe(false)
    expect(shouldShowError(null, { a: 1 })).toBe(false)
  })

  it('RateLimitError sem dado mostra o erro; com dado mantém o dado', () => {
    expect(shouldShowError(new RateLimitError(), undefined)).toBe(true)
    expect(shouldShowError(new RateLimitError(), [])).toBe(false)
  })

  it('trata dado vazio (array vazio, 0) como dado presente', () => {
    expect(shouldShowError(new Error('x'), [])).toBe(false)
    expect(shouldShowError(new Error('x'), 0)).toBe(false)
  })
})
