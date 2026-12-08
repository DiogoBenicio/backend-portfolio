// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import NpsPage from '@/app/dashboard/nps/page'

// P1 — frontend-dashboard: a página pública /dashboard/nps não oferece remoção.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }))
vi.mock('@/components/layout/PageContainer', () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/components/nps/NpsForm', () => ({ NpsForm: () => <form /> }))
vi.mock('recharts', () => {
  const Stub = () => null
  return {
    BarChart: Stub,
    Bar: Stub,
    XAxis: Stub,
    YAxis: Stub,
    Tooltip: Stub,
    Cell: Stub,
    ResponsiveContainer: Stub,
  }
})
vi.mock('@/hooks/useNpsSummary', () => ({
  useNpsSummary: () => ({
    data: {
      npsScore: 50,
      zone: 'Bom',
      totalResponses: 2,
      promoters: 1,
      passives: 1,
      detractors: 0,
      distribution: { 9: 1, 7: 1 },
    },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/hooks/useNpsResponses', () => ({
  useNpsResponses: () => ({
    data: {
      data: [
        { id: 'r1', score: 9, name: 'Ana', comment: 'Ótimo', createdAt: '2026-01-01T00:00:00Z' },
        { id: 'r2', score: 7, name: null, comment: null, createdAt: '2026-01-02T00:00:00Z' },
      ],
    },
    error: null,
    refetch: vi.fn(),
  }),
}))

describe('/dashboard/nps', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('lista avaliações mas não renderiza botão de remover/apagar', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => root.render(<NpsPage />))

    expect(container.textContent).toContain('Avaliações recentes')
    const labels = Array.from(container.querySelectorAll('button')).map(
      (b) => `${b.textContent} ${b.getAttribute('aria-label')} ${b.title}`
    )
    expect(labels.filter((l) => /remov|apag|delet/i.test(l))).toEqual([])
    act(() => root.unmount())
  })
})
