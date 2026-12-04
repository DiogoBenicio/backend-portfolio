import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryError } from '@/components/ui/QueryError'
import { RateLimitError } from '@/lib/errors'

const render = (error: unknown, message?: string) =>
  renderToStaticMarkup(createElement(QueryError, { error, onRetry: vi.fn(), message }))

describe('QueryError (estado de erro dos blocos do painel)', () => {
  it('mostra mensagem em pt-BR e botão "Tentar novamente" quando a query falha', () => {
    const html = render(new Error('timeout of 10000ms exceeded'), 'Erro ao buscar previsão.')
    expect(html).toContain('Erro ao buscar previsão.')
    expect(html).toContain('Tentar novamente')
  })

  it('mostra mensagem de limite excedido para RateLimitError (não fica vazio)', () => {
    const html = render(new RateLimitError())
    expect(html).toContain('Limite de requisições excedido')
    expect(html).not.toContain('Tentar novamente')
  })

  it('usa mensagem padrão quando nenhuma é informada', () => {
    expect(render(new Error('x'))).toContain('Não foi possível carregar')
  })
})
