import { describe, it, expect } from 'vitest'
import { createQueryClient } from '@/lib/queryClient'
import { RateLimitError } from '@/lib/errors'

describe('createQueryClient', () => {
  it('nunca relança erros de query para a árvore React (throwOnError false)', () => {
    const opts = createQueryClient().getDefaultOptions().queries
    expect(opts?.throwOnError).toBe(false)
  })

  it('erro de query fica no estado da query e não é relançado', async () => {
    const client = createQueryClient()
    const query = client.getQueryCache().build(client, {
      queryKey: ['falha'],
      queryFn: () => Promise.reject(new Error('timeout of 10000ms exceeded')),
      retry: false,
    })
    await expect(query.fetch()).rejects.toThrow()
    expect(query.state.status).toBe('error')
    expect(query.state.error).toBeInstanceOf(Error)
  })

  it('não faz retry para RateLimitError', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry as (
      n: number,
      e: unknown
    ) => boolean
    expect(retry(0, new RateLimitError())).toBe(false)
    expect(retry(0, new Error('x'))).toBe(true)
  })
})
