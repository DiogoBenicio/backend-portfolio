import path from 'path'
import { PactV3, MatchersV3 } from '@pact-foundation/pact'
import { vi } from 'vitest'

const { regex } = MatchersV3

/** Pacts versionados na raiz do repositório (sem broker). */
export const PACT_DIR = path.resolve(__dirname, '../../../../contracts/pacts')

export function newPact(provider: string): PactV3 {
  return new PactV3({
    consumer: 'frontend',
    provider,
    dir: PACT_DIR,
  })
}

/** Instante serializado pelas APIs: `2025-08-01T15:00:00Z` (com ou sem fração). */
export const isoInstant = (example = '2025-08-01T15:00:00Z') =>
  regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, example)

/**
 * Importa o cliente real apontando o baseURL para o mock server, mantendo o prefixo público
 * (`/api/weather`, `/api/nps`) que o browser enxerga. O módulo é recarregado a cada chamada,
 * pois o axios lê o baseURL na criação.
 */
export async function loadWithBaseUrl<T>(
  envVar: 'NEXT_PUBLIC_WEATHER_API_URL' | 'NEXT_PUBLIC_NPS_API_URL',
  baseUrl: string,
  modulePath: '@/lib/api/weatherClient' | '@/lib/api/npsClient'
): Promise<T> {
  vi.stubEnv(envVar, baseUrl)
  vi.resetModules()
  return (await import(modulePath)) as T
}
