// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MatchersV3 } from '@pact-foundation/pact'
import { isoInstant, loadWithBaseUrl, newPact } from './pactSupport'

type NpsModule = typeof import('@/lib/api/npsClient')

const { like, eachLike, integer, string } = MatchersV3

const pact = newPact('nps-api')
const JSON_BODY = { 'Content-Type': 'application/json' }

// Estados de provedor: o nome é o contrato com a nps-api (npsPact.verify.test.ts)
const STATE_RESPONSES = 'existem respostas NPS na página portfolio'

const PAGE = 'portfolio'

const npsResponseShape = () => ({
  id: string('clx0000000000000000000000'),
  score: integer(9),
  comment: string('Ótimo portfólio'),
  page: string(PAGE),
  createdAt: isoInstant('2025-08-01T15:00:00.000Z'),
})

/** distribution traz uma chave por nota (0..10) com a contagem. */
const distributionShape = () =>
  like(Object.fromEntries(Array.from({ length: 11 }, (_, score) => [String(score), integer(0)])))

async function withClient(run: (api: NpsModule['npsApi']) => Promise<void>): Promise<void> {
  await pact.executeTest(async (mock) => {
    const { npsApi } = await loadWithBaseUrl<NpsModule>(
      'NEXT_PUBLIC_NPS_API_URL',
      `${mock.url}/api/nps`,
      '@/lib/api/npsClient'
    )
    await run(npsApi)
  })
}

describe('contrato frontend → nps-api (npsClient)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('submit: POST /api/nps/responses', async () => {
    const input = { score: 9, comment: 'Ótimo portfólio', page: PAGE }
    pact
      .uponReceiving('submit')
      .withRequest({
        method: 'POST',
        path: '/api/nps/responses',
        headers: JSON_BODY,
        body: input,
      })
      .willRespondWith({ status: 201, headers: JSON_BODY, body: npsResponseShape() })

    await withClient(async (api) => {
      const result = await api.submit(input)
      expect(result.score).toBe(9)
      expect(result.page).toBe(PAGE)
    })
  })

  it('getSummary: GET /api/nps/summary', async () => {
    pact
      .given(STATE_RESPONSES)
      .uponReceiving('summary')
      .withRequest({ method: 'GET', path: '/api/nps/summary', query: { page: PAGE } })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          page: string(PAGE),
          totalResponses: integer(4),
          npsScore: like(25),
          zone: string('Aperfeiçoamento'),
          promoters: integer(2),
          passives: integer(1),
          detractors: integer(1),
          distribution: distributionShape(),
        },
      })

    await withClient(async (api) => {
      const result = await api.getSummary(PAGE)
      expect(result.page).toBe(PAGE)
      expect(result.totalResponses).toBe(4)
    })
  })

  it('listResponses: GET /api/nps/responses', async () => {
    pact
      .given(STATE_RESPONSES)
      .uponReceiving('list responses')
      .withRequest({
        method: 'GET',
        path: '/api/nps/responses',
        query: { page: PAGE, limit: '2', offset: '0' },
      })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          data: eachLike(npsResponseShape()),
          total: integer(4),
          limit: integer(2),
          offset: integer(0),
        },
      })

    await withClient(async (api) => {
      const result = await api.listResponses({ page: PAGE, limit: 2, offset: 0 })
      expect(result.total).toBe(4)
      expect(result.limit).toBe(2)
      expect(result.data[0].page).toBe(PAGE)
    })
  })
})
