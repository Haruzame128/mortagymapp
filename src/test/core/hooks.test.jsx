import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

vi.mock('../../services/api', () => ({ perfilApi: { getMe: vi.fn() } }))

import { useAgentSocket } from '../../hooks/useAgentSocket'
import { useHuellaEnrollment } from '../../hooks/useHuellaEnrollment'
import { usePerfilCliente } from '../../hooks/usePerfilCliente'
import { perfilApi } from '../../services/api'

describe('useAgentSocket', () => {
  let sockets
  beforeEach(() => {
    sockets = []
    vi.useFakeTimers()
    vi.stubGlobal('WebSocket', class {
      constructor(url) { this.url = url; this.close = vi.fn(() => this.onclose?.()); sockets.push(this) }
    })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('conecta, procesa mensajes y reconecta tras cerrar', () => {
    const { result, unmount } = renderHook(() => useAgentSocket())
    expect(sockets[0].url).toBe('ws://localhost:3001')
    act(() => sockets[0].onopen())
    expect(result.current.conectado).toBe(true)
    act(() => sockets[0].onmessage({ data: JSON.stringify({ type: 'init', connected: true }) }))
    expect(result.current.lectorListo).toBe(true)
    act(() => sockets[0].onmessage({ data: 'basura{' })) // no debe romper
    act(() => sockets[0].onmessage({ data: JSON.stringify({ type: 'accessResult', ok: true }) }))
    expect(result.current.ultimoResultado).toMatchObject({ ok: true })
    act(() => result.current.limpiarResultado())
    expect(result.current.ultimoResultado).toBeNull()
    act(() => sockets[0].onmessage({ data: JSON.stringify({ type: 'deviceMissing' }) }))
    expect(result.current.lectorListo).toBe(false)

    act(() => sockets[0].onclose())
    expect(result.current.conectado).toBe(false)
    act(() => { vi.advanceTimersByTime(2000) })
    expect(sockets.length).toBe(2)
    unmount()
    act(() => { vi.advanceTimersByTime(5000) })
    expect(sockets.length).toBe(2) // no reconecta tras desmontar
  })
})

describe('useHuellaEnrollment', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  const json = (b, ok = true, status = 200) => Promise.resolve({ ok, status, json: () => Promise.resolve(b) })

  it('error de conexion al agente -> status error con mensaje amigable', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Failed to fetch'))))
    const { result } = renderHook(() => useHuellaEnrollment())
    let p
    act(() => { p = result.current.start('123', 'Ana') })
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); await p })
    expect(result.current.status).toBe('error')
    expect(result.current.error).toBe('No se pudo conectar al agente.')
  })

  it('flujo feliz: waiting -> done con template, y detecta duplicado', async () => {
    vi.useFakeTimers()
    let estado = { status: 'waiting_finger', step: 1 }
    let dup = false
    vi.stubGlobal('fetch', vi.fn((url, opts) => {
      url = String(url)
      if (url.endsWith('/api/status')) return json({ connected: true })
      if (url.includes('/api/enroll/check-duplicate')) return json({ isDuplicate: dup })
      if (/\/api\/enroll\/123$/.test(url)) return json({ sessionId: 'S1' })
      if (url.includes('/api/enroll/session/S1') && opts?.method !== 'DELETE') return json(estado)
      return json({})
    }))
    const { result } = renderHook(() => useHuellaEnrollment())
    let p
    act(() => { p = result.current.start('123') })
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); await p })
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(result.current.status).toBe('waiting')
    expect(result.current.step).toBe(1)
    estado = { status: 'done', templateBase64: 'TPL' }
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(result.current.status).toBe('done')
    expect(result.current.template).toBe('TPL')

    // duplicado
    dup = true
    estado = { status: 'waiting_finger', step: 0 }
    act(() => { p = result.current.start('123') })
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); await p })
    estado = { status: 'done', templateBase64: 'TPL2' }
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(result.current.status).toBe('duplicado')
    expect(result.current.template).toBeNull()
  })

  it('BUG: polling con respuesta no-ok (500) se corta en silencio y queda "waiting" para siempre', async () => {
    vi.useFakeTimers()
    let falla = false
    vi.stubGlobal('fetch', vi.fn((url, opts) => {
      url = String(url)
      if (url.endsWith('/api/status')) return json({ connected: true })
      if (/\/api\/enroll\/123$/.test(url)) return json({ sessionId: 'S1' })
      if (url.includes('/session/S1') && opts?.method !== 'DELETE') {
        return falla ? json({}, false, 500) : json({ status: 'waiting_finger', step: 0 })
      }
      return json({})
    }))
    const { result } = renderHook(() => useHuellaEnrollment())
    let p
    act(() => { p = result.current.start('123') })
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); await p })
    falla = true
    await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    expect(result.current.status).toBe('waiting')
    expect(result.current.error).toBeNull()
  })

  it('cancel vuelve a idle y borra la sesion en el agente', async () => {
    vi.useFakeTimers()
    const f = vi.fn((url) => {
      url = String(url)
      if (url.endsWith('/api/status')) return json({ connected: true })
      if (/\/api\/enroll\/123$/.test(url)) return json({ sessionId: 'S1' })
      if (url.includes('/session/S1')) return json({ status: 'waiting_finger', step: 0 })
      return json({})
    })
    vi.stubGlobal('fetch', f)
    const { result } = renderHook(() => useHuellaEnrollment())
    let p
    act(() => { p = result.current.start('123') })
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); await p })
    await act(async () => { await result.current.cancel() })
    expect(result.current.status).toBe('idle')
    expect(f.mock.calls.some(([u, o]) => String(u).includes('/session/S1') && o?.method === 'DELETE')).toBe(true)
  })
})

describe('usePerfilCliente', () => {
  it('cachea en memoria: el segundo montaje no vuelve a pedir /me', async () => {
    perfilApi.getMe.mockResolvedValue({ nombre: 'Ana', tiene_plan_nutricion: true })
    const a = renderHook(() => usePerfilCliente())
    await waitFor(() => expect(a.result.current.perfil?.nombre).toBe('Ana'))
    const b = renderHook(() => usePerfilCliente())
    expect(b.result.current.perfil?.nombre).toBe('Ana')
    expect(perfilApi.getMe).toHaveBeenCalledTimes(1)
  })

  it('riesgo: la cache es de modulo y nunca se invalida (otro usuario en la misma SPA veria el perfil previo)', () => {
    const c = renderHook(() => usePerfilCliente())
    expect(c.result.current.perfil?.nombre).toBe('Ana') // persiste sin sesion alguna
  })
})
