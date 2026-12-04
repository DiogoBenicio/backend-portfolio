import { QueryClient } from '@tanstack/react-query'
import { isRateLimitError } from '@/lib/errors'

/**
 * QueryClient padrão. `throwOnError: false`: falha de query nunca derruba a árvore React;
 * cada bloco trata `isError` e oferece "tentar novamente".
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        refetchOnWindowFocus: false,
        retry: (_, error) => !isRateLimitError(error),
        throwOnError: false,
      },
    },
  })
}
