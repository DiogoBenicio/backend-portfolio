import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import GlobalError from '@/app/global-error'

describe('global-error (erros do root layout)', () => {
  const html = renderToStaticMarkup(
    createElement(GlobalError, { error: new Error('boom'), reset: vi.fn() })
  )

  it('renderiza o próprio <html> e <body> em pt-BR', () => {
    expect(html).toContain('<html')
    expect(html).toContain('lang="pt-BR"')
    expect(html).toContain('<body')
  })

  it('mostra mensagem em pt-BR e botão para tentar novamente', () => {
    expect(html).toContain('Algo deu errado')
    expect(html).toContain('Tentar novamente')
  })

  it('não depende de classes do CSS global (estilo inline)', () => {
    expect(html).toContain('style=')
    expect(html).not.toContain('class=')
  })
})
