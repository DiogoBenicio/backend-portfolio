import { AlertCircle } from 'lucide-react'

interface RouteErrorProps {
  reset: () => void
  showBackLink?: boolean
}

/** Tela amigável usada pelos Error Boundaries de rota (error.tsx). */
export function RouteError({ reset, showBackLink = false }: RouteErrorProps) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <AlertCircle size={40} className="text-red-500" />
      <h1 className="text-xl font-bold text-gray-900 dark:text-slate-100">Algo deu errado</h1>
      <p className="text-sm text-gray-500 dark:text-slate-400">
        Ocorreu um erro inesperado ao exibir esta página. Você pode tentar novamente
        {showBackLink ? ' ou voltar ao início.' : '.'}
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Tentar novamente
        </button>
        {showBackLink && (
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href="/"
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Voltar ao início
          </a>
        )}
      </div>
    </div>
  )
}
