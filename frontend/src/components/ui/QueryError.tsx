import { AlertCircle, RefreshCw } from 'lucide-react'
import { isRateLimitError } from '@/lib/errors'
import { cn } from '@/lib/utils/cn'

interface QueryErrorProps {
  error: unknown
  onRetry?: () => void
  message?: string
  className?: string
}

export const RATE_LIMIT_MESSAGE =
  'Limite de requisições excedido. Aguarde um pouco antes de tentar novamente.'

/** Estado de erro de um bloco que consulta dados: mensagem pt-BR + "tentar novamente". */
export function QueryError({
  error,
  onRetry,
  message = 'Não foi possível carregar os dados.',
  className,
}: QueryErrorProps) {
  const rateLimited = isRateLimitError(error)
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300',
        className
      )}
    >
      <AlertCircle size={18} />
      <span className="flex-1 text-sm">{rateLimited ? RATE_LIMIT_MESSAGE : message}</span>
      {!rateLimited && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 px-2.5 py-1 text-xs font-medium hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-900/40"
        >
          <RefreshCw size={12} />
          Tentar novamente
        </button>
      )}
    </div>
  )
}
