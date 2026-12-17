import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { authApi, clientesApi, disciplinasApi, perfilApi } from '../../services/api'

const resp = (status, body, json = true) => ({
  status, ok: status >= 200 && status < 300,
  json: json ? () => Promise.resolve(body) : () => Promise.reject(new Error('no json')),
})

describe('services/api.js (fetch wrapper)', () => {
  let fetchMock
  const hrefSetter = vi.fn()
  const realLoc = window.location

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...realLoc, set href(v) { hrefSetter(v) }, get href() { return '' } },
    })
    hrefSetter.mockClear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    Object.defineProperty(window, 'location', { configurable: true, value: realLoc })
  })

  it('agrega Authorization Bearer cuando hay token y usa el BASE_URL por defecto', async () => {
    sessionStorage.setItem('token', 'abc')
    fetchMock.mockResolvedValue(resp(200, { ok: 1 }))
    await clientesApi.getAll()
    const [url, opts] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/admin\/clientes$/)
    expect(opts.headers.Authorization).toBe('Bearer abc')
  })

  it('sin token no manda Authorization', async () => {
    fetchMock.mockResolvedValue(resp(200, {}))
    await clientesApi.getAll()
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('401 en endpoint normal limpia sesion y redirige a /login (devuelve undefined)', async () => {
    sessionStorage.setItem('token', 'abc'); sessionStorage.setItem('user', '{}')
    fetchMock.mockResolvedValue(resp(401, { error: 'x' }))
    const r = await clientesApi.getAll()
    expect(r).toBeUndefined()
    expect(sessionStorage.getItem('token')).toBeNull()
    expect(hrefSetter).toHaveBeenCalledWith('/login')
  })

  it('401 en /auth/login NO redirige: lanza el error del servidor', async () => {
    fetchMock.mockResolvedValue(resp(401, { error: 'Credenciales invalidas' }))
    await expect(authApi.login('1', 'x')).rejects.toThrow('Credenciales invalidas')
    expect(hrefSetter).not.toHaveBeenCalled()
  })

  it('error 4xx/5xx lanza Error con data adjunta', async () => {
    fetchMock.mockResolvedValue(resp(409, { error: 'dup', campo: 'dni' }))
    await expect(clientesApi.create({})).rejects.toMatchObject({ message: 'dup', data: { campo: 'dni' } })
  })

  it('BUG: 401 con cuerpo no-JSON NO desloguea (el parseo falla antes del chequeo de 401)', async () => {
    sessionStorage.setItem('token', 'abc')
    fetchMock.mockResolvedValue(resp(401, null, false))
    await expect(clientesApi.getAll()).rejects.toThrow('Error en el servidor')
    expect(sessionStorage.getItem('token')).toBe('abc')
    expect(hrefSetter).not.toHaveBeenCalled()
  })

  it('BUG: 204 / respuesta sin cuerpo se trata como error', async () => {
    fetchMock.mockResolvedValue(resp(204, null, false))
    await expect(clientesApi.remove(1)).rejects.toThrow('Error en el servidor')
  })

  it('BUG: requestForm (multipart) no maneja 401: token vencido no redirige', async () => {
    sessionStorage.setItem('token', 'abc')
    fetchMock.mockResolvedValue(resp(401, { error: 'jwt expired' }))
    await expect(disciplinasApi.create(new FormData())).rejects.toThrow('jwt expired')
    expect(hrefSetter).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('token')).toBe('abc')
  })

  it('multipart no fija Content-Type', async () => {
    fetchMock.mockResolvedValue(resp(200, {}))
    await disciplinasApi.create(new FormData())
    expect(fetchMock.mock.calls[0][1].headers['Content-Type']).toBeUndefined()
  })

  it('BUG: perfilApi.update/getRutina/guardarProgreso apuntan a endpoints que la API no define', () => {
    // API solo define GET /api/perfil/me y GET /api/perfil/horarios-musculacion (routes/perfil.js).
    fetchMock.mockResolvedValue(resp(200, {}))
    perfilApi.update({}); perfilApi.getRutina('2026-01'); perfilApi.guardarProgreso({})
    const llamadas = fetchMock.mock.calls.map(([u, o]) => `${o?.method || 'GET'} ${u.replace(/^https?:\/\/[^/]+/, '')}`)
    expect(llamadas).toEqual([
      'PATCH /api/perfil/me', 'GET /api/perfil/rutina?mes=2026-01', 'POST /api/perfil/progreso',
    ])
  })
})
