'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useNpsResponses } from '@/hooks/useNpsResponses'
import { useDeleteNpsResponse } from '@/hooks/useDeleteNpsResponse'
import { usePopulateWeather, useRefreshWeather } from '@/hooks/useAdminWeather'
import { SessionExpiredError } from '@/lib/api/adminClient'

interface Props {
  onLogout: () => void
  onSessionExpired: () => void
}

function ResultLine({ error, done }: { error: unknown; done: boolean }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        Falha na operação.
      </p>
    )
  }
  return done ? (
    <p role="status" className="text-sm text-green-600 dark:text-green-400">
      Concluído.
    </p>
  ) : null
}

export function AdminPanel({ onLogout, onSessionExpired }: Props) {
  const [npsId, setNpsId] = useState('')
  const [city, setCity] = useState('')
  const [popCity, setPopCity] = useState('')
  const [popDate, setPopDate] = useState('')

  const responses = useNpsResponses('portfolio', 20)
  const del = useDeleteNpsResponse()
  const refresh = useRefreshWeather()
  const populate = usePopulateWeather()

  // Sessão caiu durante a ação: volta ao login com "Sessão expirada"
  const handleError = (err: unknown) => {
    if (err instanceof SessionExpiredError) onSessionExpired()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Administração</h1>
        <Button variant="outline" size="sm" onClick={onLogout}>
          Sair
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Remover avaliação NPS</CardTitle>
          <CardDescription>Por id ou pela lista de avaliações recentes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              del.mutate(npsId.trim(), { onError: handleError, onSuccess: () => setNpsId('') })
            }}
          >
            <Input
              aria-label="Id da avaliação"
              placeholder="Id da avaliação"
              value={npsId}
              onChange={(e) => setNpsId(e.target.value)}
              required
            />
            <Button type="submit" disabled={del.isPending}>
              Remover
            </Button>
          </form>
          <ResultLine error={del.error} done={del.isSuccess} />
          {responses.isLoading && <p className="text-sm text-gray-500">Carregando avaliações...</p>}
          {responses.error && !responses.data && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Não foi possível carregar as avaliações.
            </p>
          )}
          {responses.data && responses.data.data.length === 0 && (
            <p className="text-sm text-gray-500">Nenhuma avaliação.</p>
          )}
          <ul className="space-y-2">
            {responses.data?.data.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-lg border border-gray-200 p-2 text-sm dark:border-slate-700"
              >
                <span className="font-bold">{item.score}</span>
                <span className="flex-1 truncate text-gray-600 dark:text-slate-400">
                  {item.name ?? 'Anônimo'}
                  {item.comment ? ` — ${item.comment}` : ''}
                </span>
                <button
                  onClick={() => del.mutate(item.id, { onError: handleError })}
                  disabled={del.isPending && del.variables === item.id}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:hover:bg-red-900/30"
                  title="Apagar avaliação"
                  aria-label={`Apagar avaliação ${item.id}`}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Atualizar clima de uma cidade</CardTitle>
          <CardDescription>Consulta a OpenWeather e grava (consome cota).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              refresh.mutate(city.trim(), { onError: handleError })
            }}
          >
            <Input
              aria-label="Cidade"
              placeholder="Cidade"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
            />
            <Button type="submit" disabled={refresh.isPending}>
              {refresh.isPending ? 'Atualizando...' : 'Atualizar'}
            </Button>
          </form>
          <ResultLine error={refresh.error} done={refresh.isSuccess} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Popular data</CardTitle>
          <CardDescription>Carrega o histórico de uma cidade em uma data.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              populate.mutate({ city: popCity.trim(), date: popDate }, { onError: handleError })
            }}
          >
            <Input
              aria-label="Cidade para popular"
              placeholder="Cidade"
              className="flex-1"
              value={popCity}
              onChange={(e) => setPopCity(e.target.value)}
              required
            />
            <Input
              aria-label="Data"
              type="date"
              className="w-auto"
              value={popDate}
              onChange={(e) => setPopDate(e.target.value)}
              required
            />
            <Button type="submit" disabled={populate.isPending}>
              {populate.isPending ? 'Populando...' : 'Popular'}
            </Button>
          </form>
          <ResultLine error={populate.error} done={populate.isSuccess} />
        </CardContent>
      </Card>
    </div>
  )
}
