import { useQuery } from '@tanstack/react-query'
import { weatherApi } from '@/lib/api/weatherClient'
import type { CurrentWeather } from '@/types/weather'

export function useWeatherByCoords(lat: number, lon: number) {
  return useQuery<CurrentWeather>({
    queryKey: ['weather', 'coords', lat, lon],
    queryFn: () => weatherApi.getCurrentByCoords(lat, lon),
    enabled: !isNaN(lat) && !isNaN(lon),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })
}
