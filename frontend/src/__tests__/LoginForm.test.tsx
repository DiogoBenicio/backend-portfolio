// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { AxiosError, AxiosHeaders } from 'axios'
import { LoginForm } from '@/components/admin/LoginForm'

// P1 — frontend-dashboard: "Sessão expirada" e contagem regressiva do 429 no login.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const tooMany = (retryAfterMs: number) =>
  new AxiosError('429', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 429,
    statusText: 'Too Many Requests',
    data: { retryAfterMs },
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

function setValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  setter.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('LoginForm', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  it('exibe "Sessão expirada" quando sinalizado e não exibe caso contrário', () => {
    act(() => root.render(<LoginForm expired onLogin={vi.fn()} />))
    expect(container.textContent).toContain('Sessão expirada')

    act(() => root.render(<LoginForm expired={false} onLogin={vi.fn()} />))
    expect(container.textContent).not.toContain('Sessão expirada')
  })

  it('exibe erro temporário quando o serviço está indisponível', () => {
    act(() => root.render(<LoginForm expired={false} unavailable onLogin={vi.fn()} />))
    expect(container.textContent).toContain('temporariamente indisponível')
  })

  it('em 429 mostra a contagem regressiva por retryAfterMs e bloqueia o botão', async () => {
    vi.useFakeTimers()
    const onLogin = vi.fn().mockRejectedValue(tooMany(5000))
    act(() => root.render(<LoginForm expired={false} onLogin={onLogin} />))

    const inputs = container.querySelectorAll('input')
    act(() => {
      setValue(inputs[0], 'admin')
      setValue(inputs[1], 'senha')
    })
    await act(async () => {
      container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const button = container.querySelector('button')!
    expect(container.textContent).toContain('Muitas tentativas de login.')
    expect(container.textContent).toContain('Aguarde 5s.')
    expect(button.disabled).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(container.textContent).toContain('Aguarde 3s.')

    await act(async () => {
      vi.advanceTimersByTime(3000)
    })
    expect(container.textContent).not.toContain('Aguarde')
    expect(button.disabled).toBe(false)
  })
})
