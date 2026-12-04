import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RateLimitError } from '@/lib/errors'
import { weatherApi } from '@/lib/api/weatherClient'

// Captura chamadas feitas pela instância interna do weatherClient.
// vi.mock é içado para o topo do arquivo; os mocks usados na factory precisam vir de vi.hoisted
const { mockGet, mockInterceptors } = vi.hoisted(() => {
  const mockGet = vi.fn()
  const mockInterceptors = {
    response: { use: vi.fn() },
  }
  return { mockGet, mockInterceptors }
})

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      get: mockGet,
      post: vi.fn(),
      interceptors: mockInterceptors,
    })),
  },
}))

describe('weatherApi.getCurrent', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /current com params city e country', async () => {
    mockGet.mockResolvedValue({ data: { city: 'Fortaleza', temperature: 30 } })
    const result = await weatherApi.getCurrent('Fortaleza', 'BR')
    expect(mockGet).toHaveBeenCalledWith('/current', {
      params: { city: 'Fortaleza', country: 'BR' },
    })
    expect(result).toEqual({ city: 'Fortaleza', temperature: 30 })
  })

  it('deve chamar GET /current sem country quando omitido', async () => {
    mockGet.mockResolvedValue({ data: { city: 'Recife' } })
    await weatherApi.getCurrent('Recife')
    expect(mockGet).toHaveBeenCalledWith('/current', {
      params: { city: 'Recife', country: undefined },
    })
  })
})

describe('weatherApi.getForecast', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /forecast com city e days', async () => {
    mockGet.mockResolvedValue({ data: { city: 'SP', forecast: [] } })
    await weatherApi.getForecast('SP', 3)
    expect(mockGet).toHaveBeenCalledWith('/forecast', { params: { city: 'SP', days: 3 } })
  })

  it('deve usar days=5 como default', async () => {
    mockGet.mockResolvedValue({ data: { city: 'SP', forecast: [] } })
    await weatherApi.getForecast('SP')
    expect(mockGet).toHaveBeenCalledWith('/forecast', { params: { city: 'SP', days: 5 } })
  })
})

describe('weatherApi.getHistory', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /history com todos os params', async () => {
    mockGet.mockResolvedValue({ data: { data: [], total: 0 } })
    await weatherApi.getHistory('Brasília', '2024-01-01', '2024-01-31', 1, 10)
    expect(mockGet).toHaveBeenCalledWith('/history', {
      params: { city: 'Brasília', from: '2024-01-01', to: '2024-01-31', page: 1, size: 10 },
      timeout: 30000,
    })
  })

  it('deve usar page=0 e size=20 como defaults', async () => {
    mockGet.mockResolvedValue({ data: { data: [], total: 0 } })
    await weatherApi.getHistory('Belém')
    expect(mockGet).toHaveBeenCalledWith('/history', {
      params: { city: 'Belém', from: undefined, to: undefined, page: 0, size: 20 },
      timeout: 30000,
    })
  })
})

describe('weatherApi.getCities', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /cities e retornar array', async () => {
    mockGet.mockResolvedValue({ data: ['São Paulo', 'Rio de Janeiro'] })
    const result = await weatherApi.getCities()
    expect(mockGet).toHaveBeenCalledWith('/cities')
    expect(result).toEqual(['São Paulo', 'Rio de Janeiro'])
  })
})

describe('weatherApi.geocode', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /geocode com params q, sem appid', async () => {
    const list = [
      {
        name: 'Uberlândia',
        localName: null,
        country: 'BR',
        state: 'Minas Gerais',
        latitude: -18.9,
        longitude: -48.27,
      },
    ]
    mockGet.mockResolvedValue({ data: list })
    const result = await weatherApi.geocode('Uberl')
    expect(mockGet).toHaveBeenCalledWith('/geocode', { params: { q: 'Uberl' } })
    expect(JSON.stringify(mockGet.mock.calls[0])).not.toContain('appid')
    expect(result).toEqual(list)
  })
})

describe('weatherApi.reverseGeocode', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /geocode/reverse com lat e lon, sem appid', async () => {
    mockGet.mockResolvedValue({ data: [] })
    const result = await weatherApi.reverseGeocode(-18.9, -48.27)
    expect(mockGet).toHaveBeenCalledWith('/geocode/reverse', {
      params: { lat: -18.9, lon: -48.27 },
    })
    expect(JSON.stringify(mockGet.mock.calls[0])).not.toContain('appid')
    expect(result).toEqual([])
  })
})

describe('weatherApi.getCurrentByCoords', () => {
  beforeEach(() => mockGet.mockReset())

  it('deve chamar GET /current/by-coords com lat e lon, sem appid', async () => {
    mockGet.mockResolvedValue({ data: { city: 'Uberlândia', temperature: 28 } })
    const result = await weatherApi.getCurrentByCoords(-18.9, -48.27)
    expect(mockGet).toHaveBeenCalledWith('/current/by-coords', {
      params: { lat: -18.9, lon: -48.27 },
    })
    expect(JSON.stringify(mockGet.mock.calls[0])).not.toContain('appid')
    expect(result).toEqual({ city: 'Uberlândia', temperature: 28 })
  })
})

describe('timeouts por chamada', () => {
  beforeEach(() => mockGet.mockReset())

  it('/sensors usa timeout de 30 s (gap-fill)', async () => {
    mockGet.mockResolvedValue({ data: { data: [] } })
    await weatherApi.getSensors('Recife', '2024-01-01T00:00:00Z', '2024-01-02T00:00:00Z')
    expect(mockGet).toHaveBeenCalledWith('/sensors', expect.objectContaining({ timeout: 30000 }))
  })

  it('/current e /forecast mantêm o timeout padrão do cliente (sem override)', async () => {
    mockGet.mockResolvedValue({ data: {} })
    await weatherApi.getCurrent('Recife')
    await weatherApi.getForecast('Recife')
    for (const call of mockGet.mock.calls) {
      expect(call[1]).not.toHaveProperty('timeout')
    }
  })
})

describe('weatherClient interceptor de erro', () => {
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
