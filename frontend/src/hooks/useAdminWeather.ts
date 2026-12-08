import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/lib/api/adminClient'

export function useRefreshWeather() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (city: string) => adminApi.refreshWeather(city),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['weather'] }),
  })
}

export function usePopulateWeather() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ city, date }: { city: string; date: string }) =>
      adminApi.populateWeather(city, date),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['weather'] }),
  })
}
