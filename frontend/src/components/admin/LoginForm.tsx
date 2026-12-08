'use client'

import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface Props {
  expired: boolean
  unavailable?: boolean
  onLogin: (username: string, password: string) => Promise<void>
}

export function LoginForm({ expired, unavailable = false, onLogin }: Props) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [waitUntil, setWaitUntil] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(0)

  useEffect(() => {
    if (waitUntil === null) return
    const tick = () => {
      const left = Math.ceil((waitUntil - Date.now()) / 1000)
      if (left <= 0) {
        setWaitUntil(null)
        setRemaining(0)
        setError(null)
      } else {
        setRemaining(left)
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [waitUntil])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      await onLogin(username, password)
      setPassword('')
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 429) {
        const ms = (err.response.data as { retryAfterMs?: unknown } | undefined)?.retryAfterMs
        setWaitUntil(Date.now() + (typeof ms === 'number' ? ms : 60_000))
        setError('Muitas tentativas de login.')
      } else if (isAxiosError(err) && err.response?.status === 401) {
        setError('Usuário ou senha inválidos.')
      } else {
        setError('Não foi possível entrar. Tente novamente.')
      }
    } finally {
      setPending(false)
    }
  }

  const blocked = waitUntil !== null

  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>Área administrativa</CardTitle>
        <CardDescription>Entre para gerenciar avaliações e dados de clima.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          {expired && (
            <p role="status" className="text-sm text-amber-600 dark:text-amber-400">
              Sessão expirada
            </p>
          )}
          {unavailable && (
            <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
              Serviço temporariamente indisponível. Tente novamente em instantes.
            </p>
          )}
          <Input
            aria-label="Usuário"
            placeholder="Usuário"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <Input
            aria-label="Senha"
            type="password"
            placeholder="Senha"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
              {blocked && remaining > 0 && ` Aguarde ${remaining}s.`}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending || blocked}>
            {pending ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
