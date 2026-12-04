import { describe, it, expect } from 'vitest'
import { shouldRetryCoords } from '@/hooks/useWeatherByCoords'
import { RateLimitError } from '@/lib/errors'

describe('shouldRetryCoords', () => {
  it('retenta uma vez em erro comum', () => {
    expect(shouldRetryCoords(0, new Error('x'))).toBe(true)
    expect(shouldRetryCoords(1, new Error('x'))).toBe(false)
  })
  it('nunca retenta RateLimitError', () => {
    expect(shouldRetryCoords(0, new RateLimitError())).toBe(false)
  })
})
