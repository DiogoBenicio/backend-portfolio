import axios, { AxiosError, isAxiosError, AxiosHeaders, InternalAxiosRequestConfig } from 'axios'
import type { CurrentWeather } from '@/types/weather'
import { RateLimitError, isAuthUrl, isGatewayRateLimit } from '@/lib/errors'

interface TokenResponse {
  accessToken: string
  expiresIn: number
}

/** ok: token renovado · invalid: 401, sem sessão · unavailable: 429/5xx/rede, sessão pode existir. */
export type RefreshResult = 'ok' | 'invalid' | 'unavailable'

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

export class SessionExpiredError extends Error {
  constructor() {
    super('Sessão expirada')
    this.name = 'SessionExpiredError'
  }
}

// Access token apenas em memória: nunca localStorage, sessionStorage, cookie ou URL.
let accessToken: string | null = null
// Um único refresh em voo; refresh token rotaciona a cada uso, então chamadas paralelas devem compartilhar.
let refreshInFlight: Promise<RefreshResult> | null = null

export const getAccessToken = (): string | null => accessToken
export const clearAccessToken = (): void => {
  accessToken = null
}

// Chamadas pesadas (populate) esperam mais que as leves
export const adminClient = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

adminClient.interceptors.request.use((config) => {
  if (isAuthUrl(config.url)) {
    // Cookie de refresh só viaja em /api/auth/* (Path do cookie); nunca Bearer nessas rotas.
    config.withCredentials = true
  } else if (accessToken) {
    config.headers = AxiosHeaders.from(config.headers)
    config.headers.set('Authorization', `Bearer ${accessToken}`)
  }
  return config
})

adminClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined
    const status = error.response?.status

    if (isGatewayRateLimit(status, error.response?.data, config?.url)) {
      const retryAfter = error.response?.headers['retry-after'] as string | undefined
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('rate-limit', { detail: { retryAfter } }))
      }
      return Promise.reject(new RateLimitError())
    }

    // 403 em rota protegida: token que não deveria existir (ex.: segredo trocado). Login direto, sem refresh.
    if (status === 403 && !isAuthUrl(config?.url)) {
      clearAccessToken()
      return Promise.reject(new SessionExpiredError())
    }

    // 401 em rota protegida: um refresh e uma repetição. /api/auth/* nunca tenta refresh.
    if (status === 401 && config && !config._retried && !isAuthUrl(config.url)) {
      config._retried = true
      const sentWith = AxiosHeaders.from(config.headers).get('Authorization')
      // Outro 401 simultâneo pode já ter renovado o token: repete sem novo refresh.
      const renewed = sentWith !== `Bearer ${accessToken}` && accessToken !== null
      if (!renewed && (await adminApi.refresh()) !== 'ok') {
        clearAccessToken()
        return Promise.reject(new SessionExpiredError())
      }
      return adminClient(config)
    }

    return Promise.reject(error)
  }
)

export const adminApi = {
  login: async (username: string, password: string): Promise<void> => {
    const { data } = await adminClient.post<TokenResponse>('/auth/login', { username, password })
    accessToken = data.accessToken
  },

  /** Renova o access token pelo cookie de refresh; nunca rejeita. Só 401 limpa o token. */
  refresh: (): Promise<RefreshResult> => {
    if (!refreshInFlight) {
      refreshInFlight = adminClient
        .post<TokenResponse>('/auth/refresh')
        .then(({ data }) => {
          accessToken = data.accessToken
          return 'ok' as const
        })
        .catch((err: unknown): RefreshResult => {
          if (isAxiosError(err) && err.response?.status === 401) {
            clearAccessToken()
            return 'invalid'
          }
          return 'unavailable'
        })
        .finally(() => {
          refreshInFlight = null
        })
    }
    return refreshInFlight
  },

  logout: async (): Promise<void> => {
    try {
      await adminClient.post('/auth/logout')
    } catch {
      // sessão local é descartada mesmo se o gateway falhar
    } finally {
      clearAccessToken()
    }
  },

  deleteNpsResponse: (id: string): Promise<void> =>
    adminClient.delete(`/nps/responses/${encodeURIComponent(id)}`).then(() => undefined),

  refreshWeather: (city: string): Promise<CurrentWeather> =>
    adminClient.post('/weather/refresh', { city }).then((r) => r.data),

  populateWeather: (city: string, date: string): Promise<CurrentWeather> =>
    adminClient.post('/weather/populate', null, { params: { city, date } }).then((r) => r.data),
}
