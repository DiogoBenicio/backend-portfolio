// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import MockAdapter from 'axios-mock-adapter'
import {
  adminApi,
  adminClient,
  getAccessToken,
  clearAccessToken,
  SessionExpiredError,
} from '@/lib/api/adminClient'

// P0 — frontend-dashboard: "Token de acesso só em memória" e "Área administrativa";
// P1 — rate-limiting: "Login excedeu o limite" não aciona o bloqueio global de 1 h.

const makeTokens = (n: number) => ({ accessToken: `access-${n}`, expiresIn: 900 })
const DELETE_URL = '/nps/responses/abc-123'

describe('adminClient', () => {
  let mock: MockAdapter
  let rateLimitListener: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    clearAccessToken()
    mock = new MockAdapter(adminClient)
    rateLimitListener = vi.fn()
    window.addEventListener('rate-limit', rateLimitListener)
  })

  afterEach(() => {
    window.removeEventListener('rate-limit', rateLimitListener)
    mock.restore()
    clearAccessToken()
  })

  describe('login', () => {
    it('deve fazer POST /auth/login com credenciais e withCredentials', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))

      await adminApi.login('admin', 'senha')

      expect(mock.history.post).toHaveLength(1)
      expect(mock.history.post[0].url).toBe('/auth/login')
      expect(JSON.parse(mock.history.post[0].data)).toEqual({
        username: 'admin',
        password: 'senha',
      })
      expect(mock.history.post[0].withCredentials).toBe(true)
    })

    it('deve guardar o access token em memória', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))

      await adminApi.login('admin', 'senha')

      expect(getAccessToken()).toBe('access-1')
    })

    it('deve rejeitar com o erro do axios em 401 e não tentar refresh', async () => {
      mock.onPost('/auth/login').reply(401, {
        status: 401,
        error: 'Unauthorized',
        message: 'Usuário ou senha inválidos',
      })

      await expect(adminApi.login('admin', 'errada')).rejects.toMatchObject({
        response: { status: 401, data: { message: 'Usuário ou senha inválidos' } },
      })

      expect(mock.history.post.map((r) => r.url)).toEqual(['/auth/login'])
      expect(getAccessToken()).toBeNull()
    })
  })

  describe('Bearer e chamadas protegidas', () => {
    it('deve anexar Authorization: Bearer nas chamadas protegidas', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      mock.onDelete(DELETE_URL).reply(204)
      await adminApi.login('admin', 'senha')

      await adminApi.deleteNpsResponse('abc-123')

      expect(mock.history.delete).toHaveLength(1)
      expect(mock.history.delete[0].url).toBe(DELETE_URL)
      expect(mock.history.delete[0].headers?.Authorization).toBe('Bearer access-1')
    })

    it('não deve usar withCredentials nas chamadas fora de /auth', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      mock.onDelete(DELETE_URL).reply(204)
      await adminApi.login('admin', 'senha')

      await adminApi.deleteNpsResponse('abc-123')

      expect(mock.history.delete[0].withCredentials).toBeFalsy()
    })

    it('não deve enviar Authorization no login', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))

      await adminApi.login('admin', 'senha')

      expect(mock.history.post[0].headers?.Authorization).toBeUndefined()
    })
  })

  describe('refresh em 401', () => {
    const arrangeExpiredSession = async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      await adminApi.login('admin', 'senha')
    }

    it('deve fazer um único refresh para dois 401 simultâneos e repetir as duas chamadas', async () => {
      await arrangeExpiredSession()
      mock.onPost('/auth/refresh').reply(200, makeTokens(2))
      mock
        .onDelete(DELETE_URL)
        .reply((config) =>
          config.headers?.Authorization === 'Bearer access-2' ? [204] : [401, { status: 401 }]
        )

      const results = await Promise.all([
        adminApi.deleteNpsResponse('abc-123'),
        adminApi.deleteNpsResponse('abc-123'),
      ])

      expect(results).toEqual([undefined, undefined])
      const refreshes = mock.history.post.filter((r) => r.url === '/auth/refresh')
      expect(refreshes).toHaveLength(1)
      expect(refreshes[0].withCredentials).toBe(true)
      expect(mock.history.delete).toHaveLength(4)
      expect(mock.history.delete.slice(2).map((r) => r.headers?.Authorization)).toEqual([
        'Bearer access-2',
        'Bearer access-2',
      ])
      expect(getAccessToken()).toBe('access-2')
    })

    it('deve repetir a chamada uma única vez, sem laço de refresh, se o retry também der 401', async () => {
      await arrangeExpiredSession()
      mock.onPost('/auth/refresh').reply(200, makeTokens(2))
      mock.onDelete(DELETE_URL).reply(401, { status: 401 })

      await expect(adminApi.deleteNpsResponse('abc-123')).rejects.toBeDefined()

      expect(mock.history.post.filter((r) => r.url === '/auth/refresh')).toHaveLength(1)
      expect(mock.history.delete).toHaveLength(2)
    })

    it('deve rejeitar com SessionExpiredError e limpar o token quando o refresh falha', async () => {
      await arrangeExpiredSession()
      mock.onPost('/auth/refresh').reply(401, { status: 401, message: 'Sessão expirada' })
      mock.onDelete(DELETE_URL).reply(401, { status: 401 })

      await expect(adminApi.deleteNpsResponse('abc-123')).rejects.toBeInstanceOf(
        SessionExpiredError
      )

      expect(getAccessToken()).toBeNull()
      expect(mock.history.delete).toHaveLength(1)
    })

    it('deve permitir novo refresh depois de uma falha (a promessa em voo é liberada)', async () => {
      await arrangeExpiredSession()
      mock.onPost('/auth/refresh').replyOnce(401).onPost('/auth/refresh').reply(200, makeTokens(3))
      mock
        .onDelete(DELETE_URL)
        .reply((config) => (config.headers?.Authorization === 'Bearer access-3' ? [204] : [401]))

      await expect(adminApi.deleteNpsResponse('abc-123')).rejects.toBeInstanceOf(
        SessionExpiredError
      )
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      await adminApi.login('admin', 'senha')
      await adminApi.deleteNpsResponse('abc-123')

      expect(mock.history.post.filter((r) => r.url === '/auth/refresh')).toHaveLength(2)
      expect(getAccessToken()).toBe('access-3')
    })

    it('não deve tentar refresh em 401 de /auth/refresh', async () => {
      mock.onPost('/auth/refresh').reply(401, { status: 401 })

      await expect(adminApi.refresh()).resolves.toBe('invalid')

      expect(mock.history.post.filter((r) => r.url === '/auth/refresh')).toHaveLength(1)
      expect(getAccessToken()).toBeNull()
    })
  })

  describe('403 em rota protegida', () => {
    it('deve limpar o token e rejeitar com SessionExpiredError sem tentar refresh', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      mock.onDelete(DELETE_URL).reply(403, { status: 403 })
      await adminApi.login('admin', 'senha')

      await expect(adminApi.deleteNpsResponse('abc-123')).rejects.toBeInstanceOf(
        SessionExpiredError
      )

      expect(getAccessToken()).toBeNull()
      expect(mock.history.post.filter((r) => r.url === '/auth/refresh')).toHaveLength(0)
      expect(mock.history.delete).toHaveLength(1)
    })

    it('não deve tratar 403 de /auth/* como sessão expirada', async () => {
      mock.onPost('/auth/login').reply(403, { status: 403 })

      await expect(adminApi.login('admin', 'senha')).rejects.toMatchObject({
        response: { status: 403 },
      })
    })
  })

  describe('sessão silenciosa ao abrir /admin', () => {
    it('deve devolver unavailable em 503 no refresh, sem limpar o token', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      await adminApi.login('admin', 'senha')
      mock.onPost('/auth/refresh').reply(503)

      expect(await adminApi.refresh()).toBe('unavailable')
      expect(getAccessToken()).toBe('access-1')
    })

    it('deve devolver unavailable em 429 e em erro de rede', async () => {
      mock.onPost('/auth/refresh').replyOnce(429).onPost('/auth/refresh').networkError()

      expect(await adminApi.refresh()).toBe('unavailable')
      expect(await adminApi.refresh()).toBe('unavailable')
    })

    it('durante o uso, refresh indisponível rejeita a chamada com SessionExpiredError', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      await adminApi.login('admin', 'senha')
      mock.onPost('/auth/refresh').reply(503)
      mock.onDelete(DELETE_URL).reply(401)

      await expect(adminApi.deleteNpsResponse('abc-123')).rejects.toBeInstanceOf(
        SessionExpiredError
      )
    })

    it('deve restaurar a sessão por refresh e guardar o token em memória', async () => {
      mock.onPost('/auth/refresh').reply(200, makeTokens(7))

      const restored = await adminApi.refresh()

      expect(restored).toBe('ok')
      expect(getAccessToken()).toBe('access-7')
    })

    it('deve devolver false quando não há sessão (refresh 401)', async () => {
      mock.onPost('/auth/refresh').reply(401, { status: 401 })

      expect(await adminApi.refresh()).toBe('invalid')
      expect(getAccessToken()).toBeNull()
    })
  })

  describe('logout', () => {
    it('deve chamar POST /auth/logout com withCredentials e limpar o token mesmo se falhar', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      mock.onPost('/auth/logout').reply(500)
      await adminApi.login('admin', 'senha')

      await adminApi.logout()

      const logouts = mock.history.post.filter((r) => r.url === '/auth/logout')
      expect(logouts).toHaveLength(1)
      expect(logouts[0].withCredentials).toBe(true)
      expect(getAccessToken()).toBeNull()
    })
  })

  describe('429 do login não aciona o bloqueio global', () => {
    const tooMany = {
      status: 429,
      error: 'Too Many Requests',
      message: 'Muitas requisições. Aguarde antes de tentar novamente.',
      retryAfter: '1 minute',
      retryAfterMs: 42000,
    }

    it('não deve emitir rate-limit nem gravar rl-blocked-until', async () => {
      mock.onPost('/auth/login').reply(429, tooMany, { 'retry-after': '42' })

      await expect(adminApi.login('admin', 'senha')).rejects.toBeDefined()

      expect(rateLimitListener).not.toHaveBeenCalled()
      expect(localStorage.getItem('rl-blocked-until')).toBeNull()
    })

    it('deve rejeitar com o erro do axios para a tela ler retryAfterMs, e não com RateLimitError', async () => {
      mock.onPost('/auth/login').reply(429, tooMany, { 'retry-after': '42' })

      await expect(adminApi.login('admin', 'senha')).rejects.toMatchObject({
        isAxiosError: true,
        response: { status: 429, data: { retryAfterMs: 42000 } },
      })
    })

    it('não deve emitir rate-limit para 429 de /auth/refresh', async () => {
      mock.onPost('/auth/refresh').reply(429, tooMany)

      await adminApi.refresh()

      expect(rateLimitListener).not.toHaveBeenCalled()
      expect(localStorage.getItem('rl-blocked-until')).toBeNull()
    })
  })

  describe('token fora do armazenamento do navegador', () => {
    it('não deve gravar o token em localStorage nem sessionStorage (login, refresh e chamada)', async () => {
      mock.onPost('/auth/login').reply(200, makeTokens(1))
      mock.onPost('/auth/refresh').reply(200, makeTokens(2))
      mock
        .onDelete(DELETE_URL)
        .reply((config) => (config.headers?.Authorization === 'Bearer access-2' ? [204] : [401]))

      await adminApi.login('admin', 'senha')
      await adminApi.deleteNpsResponse('abc-123')

      expect(getAccessToken()).toBe('access-2')
      expect(localStorage.length).toBe(0)
      expect(sessionStorage.length).toBe(0)
      expect(document.cookie).toBe('')
    })
  })
})
