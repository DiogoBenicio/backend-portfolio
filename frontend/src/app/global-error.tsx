'use client'

import { useEffect } from 'react'

/**
 * Boundary global do App Router: captura erros do root layout (que o error.tsx
 * não pega). Como substitui o layout, renderiza <html>/<body> e usa estilo
 * inline, sem depender do CSS global.
 */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0f172a',
          color: '#f1f5f9',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <main style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>Algo deu errado</h1>
          <p style={{ fontSize: 14, color: '#94a3b8', margin: '0 0 16px' }}>
            Ocorreu um erro inesperado ao carregar o portfólio. Você pode tentar novamente.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: '#2563eb',
              color: '#fff',
              border: 0,
              borderRadius: 6,
              padding: '8px 16px',
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  )
}
