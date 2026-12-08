'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminApi } from '@/lib/api/adminClient'

export type AdminSessionStatus = 'checking' | 'anonymous' | 'authenticated'

/** Sessão do admin: refresh silencioso ao montar; token fica só em memória (adminClient). */
export function useAdminSession() {
  const [status, setStatus] = useState<AdminSessionStatus>('checking')
  const [expired, setExpired] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let active = true
    void adminApi.refresh().then((result) => {
      if (!active) return
      setUnavailable(result === 'unavailable')
      setStatus(result === 'ok' ? 'authenticated' : 'anonymous')
    })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    await adminApi.login(username, password)
    setExpired(false)
    setUnavailable(false)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    await adminApi.logout()
    setExpired(false)
    setStatus('anonymous')
  }, [])

  const expire = useCallback(() => {
    setExpired(true)
    setStatus('anonymous')
  }, [])

  return { status, expired, unavailable, login, logout, expire }
}
