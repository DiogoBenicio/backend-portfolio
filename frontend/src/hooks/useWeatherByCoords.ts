import { useQuery } from '@tanstack/react-query'
import { weatherApi } from '@/lib/api/weatherClient'
import { isRateLimitError } from '@/lib/errors'
import type { CurrentWeather } from '@/types/weather'

export const shouldRetryCoords = (count: number, error: unknown) =>
  !isRateLimitError(error) && count < 1

export function useWeatherByCoords(lat: number, lon: number) {
  return useQuery<CurrentWeather>({
    queryKey: ['weather', 'coords', lat, lon],
    queryFn: () => weatherApi.getCurrentByCoords(lat, lon),
    enabled: !isNaN(lat) && !isNaN(lon),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryCoords,
  })
}
