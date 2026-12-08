'use client'

import { LoginForm } from '@/components/admin/LoginForm'
import { AdminPanel } from '@/components/admin/AdminPanel'
import { PageLoader } from '@/components/ui/PageLoader'
import { useAdminSession } from '@/hooks/useAdminSession'

export default function AdminPage() {
  const { status, expired, unavailable, login, logout, expire } = useAdminSession()

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 dark:bg-gray-950">
      <div className="mx-auto max-w-3xl">
        {status === 'checking' && <PageLoader label="Verificando sessão" />}
        {status === 'anonymous' && (
          <LoginForm expired={expired} unavailable={unavailable} onLogin={login} />
        )}
        {status === 'authenticated' && (
          <AdminPanel onLogout={() => void logout()} onSessionExpired={expire} />
        )}
      </div>
    </main>
  )
}
