import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RateLimitError } from '@/lib/errors'
import { npsApi } from '@/lib/api/npsClient'

// vi.mock é içado para o topo do arquivo; os mocks usados na factory precisam vir de vi.hoisted
const { mockGet, mockPost, mockDelete, mockInterceptors } = vi.hoisted(() => {
  const mockGet = vi.fn()
  const mockPost = vi.fn()
  const mockDelete = vi.fn()
  const mockInterceptors = {
    response: { use: vi.fn() },
  }
  return { mockGet, mockPost, mockDelete, mockInterceptors }
})

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      get: mockGet,
      post: mockPost,
      delete: mockDelete,
      interceptors: mockInterceptors,
    })),
  },
}))

describe('npsApi.submit', () => {
  beforeEach(() => mockPost.mockReset())

  it('deve fazer POST /responses com o input correto', async () => {
    const input = { score: 9, comment: 'Ótimo!', page: 'portfolio' }
    mockPost.mockResolvedValue({ data: { id: '1', ...input, createdAt: new Date().toISOString() } })

    const result = await npsApi.submit(input)

    expect(mockPost).toHaveBeenCalledWith('/responses', input)
    expect(result.score).toBe(9)
  })
})

describe('npsApi.getSummary', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve fazer GET /summary com page como param', async () => {
    mockGet.mockResolvedValue({ data: { npsScore: 80, zone: 'Excelência', totalResponses: 10 } })
    const result = await npsApi.getSummary('portfolio')
    expect(mockGet).toHaveBeenCalledWith('/summary', { params: { page: 'portfolio' } })
    expect(result.zone).toBe('Excelência')
  })

  it('deve funcionar sem page (undefined)', async () => {
    mockGet.mockResolvedValue({ data: { npsScore: 0, zone: 'Crítico', totalResponses: 0 } })
    await npsApi.getSummary()
    expect(mockGet).toHaveBeenCalledWith('/summary', { params: { page: undefined } })
  })
})

describe('npsApi.listResponses', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve fazer GET /responses com params de paginação', async () => {
    mockGet.mockResolvedValue({ data: { data: [], total: 0, limit: 5, offset: 10 } })
    await npsApi.listResponses({ page: 'portfolio', limit: 5, offset: 10 })
    expect(mockGet).toHaveBeenCalledWith('/responses', {
      params: { page: 'portfolio', limit: 5, offset: 10 },
    })
  })

  it('deve funcionar sem params', async () => {
    mockGet.mockResolvedValue({ data: { data: [], total: 0, limit: 10, offset: 0 } })
    await npsApi.listResponses()
    expect(mockGet).toHaveBeenCalledWith('/responses', { params: undefined })
  })
})

describe('npsClient interceptor de erro', () => {
  const handler = () =>
    mockInterceptors.response.use.mock.calls[0][1] as (e: unknown) => Promise<never>
  const makeError = (status: number, data: unknown) => ({
    response: { status, data, headers: { 'retry-after': '60' } },
  })
  let listener: ReturnType<typeof vi.fn>

  beforeEach(() => {
    listener = vi.fn()
    const fakeWindow = new EventTarget()
    fakeWindow.addEventListener('rate-limit', listener)
    vi.stubGlobal('window', fakeWindow)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('429 do gateway (retryAfterMs) rejeita RateLimitError e dispara evento', async () => {
    await expect(handler()(makeError(429, { retryAfterMs: 3600000 }))).rejects.toBeInstanceOf(
      RateLimitError
    )
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('429 do provedor (sem retryAfterMs) rejeita o erro original, sem evento', async () => {
    const err = makeError(429, {
      status: 429,
      error: 'Too Many Requests',
      message: 'Limite da API externa atingido',
    })
    await expect(handler()(err)).rejects.toBe(err)
    expect(listener).not.toHaveBeenCalled()
  })

  it('500 legado com "Muitas requisições" rejeita RateLimitError e dispara evento', async () => {
    await expect(
      handler()(makeError(500, { message: 'Muitas requisições, tente depois' }))
    ).rejects.toBeInstanceOf(RateLimitError)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('500 comum rejeita o erro original, sem evento', async () => {
    const err = makeError(500, { message: 'Erro interno' })
    await expect(handler()(err)).rejects.toBe(err)
    expect(listener).not.toHaveBeenCalled()
  })
})
