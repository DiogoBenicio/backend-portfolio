import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/lib/api/adminClient'

export function useDeleteNpsResponse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteNpsResponse(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['nps-responses'] })
      queryClient.invalidateQueries({ queryKey: ['nps', 'summary'] })
    },
  })
}
