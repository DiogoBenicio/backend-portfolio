// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MatchersV3 } from '@pact-foundation/pact'
import { isoInstant, loadWithBaseUrl, newPact } from './pactSupport'

type WeatherModule = typeof import('@/lib/api/weatherClient')

const { eachLike, integer, decimal, string, regex } = MatchersV3

const isoDate = (example: string) => regex(/^\d{4}-\d{2}-\d{2}$/, example)

const pact = newPact('weather-api')
const JSON_BODY = { 'Content-Type': 'application/json' }

// Estados de provedor: o nome é o contrato com a weather-api (WeatherApiPactVerificationIT)
const STATE_PROVIDER_KNOWS_CITY = 'o provedor de clima conhece Uberlândia'
const STATE_PROVIDER_KNOWS_COORDS = 'o provedor de clima conhece as coordenadas -18.9,-48.3'
const STATE_GEOCODING = 'o geocoding encontra Uberlândia'
const STATE_FORECAST = 'o provedor tem previsão para Uberlândia'
const STATE_READINGS = 'existem leituras de Uberlândia em 2025-08-01'

const CITY = 'Uberlândia'
const WINDOW = { from: '2025-08-01T00:00:00Z', to: '2025-08-01T03:00:00Z' }

/** Forma de um clima atual: chaves obrigatórias, valores por tipo. */
const currentWeatherShape = () => ({
  city: string(CITY),
  country: string('BR'),
  latitude: decimal(-18.9),
  longitude: decimal(-48.3),
  temperature: decimal(22.5),
  feelsLike: decimal(23.1),
  humidity: integer(60),
  pressure: integer(1012),
  windSpeed: decimal(15.0),
  windDirection: string('NE'),
  description: string('ensolarado'),
  icon: string('01d'),
  uvIndex: integer(5),
  rainfall: decimal(0.0),
  timestamp: isoInstant(),
})

const geoLocationShape = () => ({
  name: string(CITY),
  localName: string(CITY),
  country: string('BR'),
  state: string('Minas Gerais'),
  latitude: decimal(-18.9),
  longitude: decimal(-48.3),
})

async function withClient(run: (api: WeatherModule['weatherApi']) => Promise<void>): Promise<void> {
  await pact.executeTest(async (mock) => {
    const { weatherApi } = await loadWithBaseUrl<WeatherModule>(
      'NEXT_PUBLIC_WEATHER_API_URL',
      `${mock.url}/api/weather`,
      '@/lib/api/weatherClient'
    )
    await run(weatherApi)
  })
}

describe('contrato frontend → weather-api (weatherClient)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('current: GET /api/weather/current', async () => {
    pact
      .given(STATE_PROVIDER_KNOWS_CITY)
      .uponReceiving('current')
      .withRequest({
        method: 'GET',
        path: '/api/weather/current',
        query: { city: CITY, country: 'BR' },
      })
      .willRespondWith({ status: 200, headers: JSON_BODY, body: currentWeatherShape() })

    await withClient(async (api) => {
      const result = await api.getCurrent(CITY, 'BR')
      expect(result.city).toBe(CITY)
      expect(result.temperature).toBe(22.5)
    })
  })

  it('current/by-coords: GET /api/weather/current/by-coords', async () => {
    pact
      .given(STATE_PROVIDER_KNOWS_COORDS)
      .uponReceiving('current by-coords')
      .withRequest({
        method: 'GET',
        path: '/api/weather/current/by-coords',
        query: { lat: '-18.9', lon: '-48.3' },
      })
      .willRespondWith({ status: 200, headers: JSON_BODY, body: currentWeatherShape() })

    await withClient(async (api) => {
      const result = await api.getCurrentByCoords(-18.9, -48.3)
      expect(result.latitude).toBe(-18.9)
    })
  })

  it('geocode: GET /api/weather/geocode', async () => {
    pact
      .given(STATE_GEOCODING)
      .uponReceiving('geocode')
      .withRequest({ method: 'GET', path: '/api/weather/geocode', query: { q: 'Uberl' } })
      .willRespondWith({ status: 200, headers: JSON_BODY, body: eachLike(geoLocationShape()) })

    await withClient(async (api) => {
      const result = await api.geocode('Uberl')
      expect(result[0].name).toBe(CITY)
      expect(result[0].country).toBe('BR')
    })
  })

  it('geocode/reverse: GET /api/weather/geocode/reverse', async () => {
    pact
      .given(STATE_GEOCODING)
      .uponReceiving('geocode reverse')
      .withRequest({
        method: 'GET',
        path: '/api/weather/geocode/reverse',
        query: { lat: '-18.9', lon: '-48.3' },
      })
      .willRespondWith({ status: 200, headers: JSON_BODY, body: eachLike(geoLocationShape()) })

    await withClient(async (api) => {
      const result = await api.reverseGeocode(-18.9, -48.3)
      expect(result[0].name).toBe(CITY)
    })
  })

  it('forecast: GET /api/weather/forecast', async () => {
    pact
      .given(STATE_FORECAST)
      .uponReceiving('forecast')
      .withRequest({
        method: 'GET',
        path: '/api/weather/forecast',
        query: { city: CITY, days: '3' },
      })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          city: string(CITY),
          country: string('BR'),
          forecast: eachLike({
            date: isoDate('2025-08-02'),
            tempMin: decimal(15.0),
            tempMax: decimal(28.0),
            humidity: integer(55),
            description: string('céu limpo'),
            icon: string('01d'),
            rainfall: decimal(0.0),
          }),
        },
      })

    await withClient(async (api) => {
      const result = await api.getForecast(CITY, 3)
      expect(result.city).toBe(CITY)
      expect(result.forecast[0].date).toBe('2025-08-02')
    })
  })

  it('history: GET /api/weather/history', async () => {
    pact
      .given(STATE_READINGS)
      .uponReceiving('history')
      .withRequest({
        method: 'GET',
        path: '/api/weather/history',
        query: { city: CITY, ...WINDOW, page: '0', size: '20' },
      })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          // O provedor devolve leituras completas (sem `id`); o cliente lê apenas estes campos.
          content: eachLike({
            city: string(CITY),
            temperature: decimal(22.5),
            humidity: integer(60),
            timestamp: isoInstant(),
          }),
          page: integer(0),
          size: integer(20),
          totalElements: integer(5),
          totalPages: integer(1),
        },
      })

    await withClient(async (api) => {
      const result = await api.getHistory(CITY, WINDOW.from, WINDOW.to)
      expect(result.page).toBe(0)
      expect(result.content[0].city).toBe(CITY)
    })
  })

  it('cities: GET /api/weather/cities', async () => {
    pact
      .given(STATE_READINGS)
      .uponReceiving('cities')
      .withRequest({ method: 'GET', path: '/api/weather/cities' })
      .willRespondWith({ status: 200, headers: JSON_BODY, body: eachLike(string(CITY)) })

    await withClient(async (api) => {
      expect(await api.getCities()).toContain(CITY)
    })
  })

  it('sensors: GET /api/weather/sensors', async () => {
    pact
      .given(STATE_READINGS)
      .uponReceiving('sensors')
      .withRequest({
        method: 'GET',
        path: '/api/weather/sensors',
        query: { city: CITY, ...WINDOW },
      })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          city: string(CITY),
          data: eachLike({
            timestamp: isoInstant(),
            temperature: decimal(22.5),
            feelsLike: decimal(23.1),
            humidity: integer(60),
            pressure: integer(1012),
            windSpeed: decimal(15.0),
            rainfall: decimal(0.0),
            uvIndex: integer(5),
            dewPoint: decimal(0.0),
            radiation: decimal(0.0),
          }),
        },
      })

    await withClient(async (api) => {
      const result = await api.getSensors(CITY, WINDOW.from, WINDOW.to)
      expect(result.city).toBe(CITY)
      expect(result.data.length).toBeGreaterThan(0)
    })
  })

  it('calendar: GET /api/weather/calendar', async () => {
    pact
      .given(STATE_READINGS)
      .uponReceiving('calendar')
      .withRequest({
        method: 'GET',
        path: '/api/weather/calendar',
        query: { city: CITY, year: '2025', month: '8' },
      })
      .willRespondWith({
        status: 200,
        headers: JSON_BODY,
        body: {
          city: string(CITY),
          year: integer(2025),
          month: integer(8),
          daysWithData: eachLike(isoDate('2025-08-01')),
        },
      })

    await withClient(async (api) => {
      const result = await api.getCalendar(CITY, 2025, 8)
      expect(result.year).toBe(2025)
      expect(result.daysWithData).toContain('2025-08-01')
    })
  })
})
