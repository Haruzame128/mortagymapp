import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'

// Disciplina.jsx hace Modal.setAppElement('#root') al importarse (ver main.jsx).
vi.hoisted(() => {
  const d = document.createElement('div')
  d.id = 'root'
  document.body.appendChild(d)
})

// Todas las llamadas de api.js quedan colgadas (nunca resuelven): solo nos interesa el ruteo.
vi.mock('../../services/api', async (importOriginal) => {
  const orig = await importOriginal()
  const pending = () => new Promise(() => {})
  const out = {}
  for (const [k, v] of Object.entries(orig)) {
    out[k] = v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).map((m) => [m, pending]))
      : v
  }
  return out
})
vi.mock('/favicon2.png', () => ({ default: 'favicon2.png' }))
vi.mock('../../pages/Home', () => ({ default: () => <div>HOME</div> }))

import App from '../../App'
import { AuthProvider } from '../../context/AuthContext'

function Probe() {
  const l = useLocation()
  return <div data-testid="loc">{l.pathname}</div>
}

const ROLES = ['Administrador', 'Profesor', 'Recepcion', 'Cliente', 'Medico', 'Editor', 'Nutricionista']
const AREAS = {
  Administrador: '/admin/gastos',
  Profesor: '/profesor/alumnos-profesor',
  Recepcion: '/recepcion/dashboard',
  Cliente: '/perfil',
  Medico: '/medico',
  Editor: '/editor/disciplinas',
  Nutricionista: '/nutricion',
}

async function ir(path, rol) {
  if (rol) {
    sessionStorage.setItem('token', 't')
    sessionStorage.setItem('user', JSON.stringify({ rol, nombre: 'X' }))
  }
  const r = render(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
      <App />
    </MemoryRouter>,
  )
  await waitFor(() => r.getByTestId('loc'))
  return r.getByTestId('loc').textContent
}

describe('ruteo por rol (App + ProtectedRoute)', () => {
  beforeEach(() => { cleanup(); sessionStorage.clear() })

  it('sin sesion, toda area protegida redirige a /login', async () => {
    for (const p of Object.values(AREAS)) {
      cleanup()
      expect(await ir(p)).toBe('/login')
    }
  })

  for (const rol of ROLES) {
    it(`${rol} accede a su area y es expulsado de las ajenas (a "/")`, async () => {
      expect(await ir(AREAS[rol], rol)).toBe(AREAS[rol])
      for (const otro of ROLES.filter((r) => r !== rol)) {
        cleanup()
        expect(await ir(AREAS[otro], rol), `${rol} -> ${AREAS[otro]}`).toBe('/')
      }
    })
  }

  it('rol desconocido no entra a ninguna area protegida', async () => {
    for (const p of Object.values(AREAS)) {
      cleanup()
      expect(await ir(p, 'Hacker')).toBe('/')
    }
  })

  it('indices redirigen a la subruta por defecto', async () => {
    expect(await ir('/admin', 'Administrador')).toBe('/admin/gastos')
    cleanup()
    expect(await ir('/profesor', 'Profesor')).toBe('/profesor/alumnos-profesor')
    cleanup()
    expect(await ir('/recepcion', 'Recepcion')).toBe('/recepcion/dashboard')
    cleanup()
    expect(await ir('/editor', 'Editor')).toBe('/editor/disciplinas')
  })

  it('Recepcion puede usar las pantallas compartidas con admin bajo /recepcion', async () => {
    expect(await ir('/recepcion/matriculas', 'Recepcion')).toBe('/recepcion/matriculas')
    cleanup()
    expect(await ir('/recepcion/usuarios/5', 'Recepcion')).toBe('/recepcion/usuarios/5')
  })

  it('Recepcion no entra a /admin/matriculas; Admin no entra a /recepcion/*', async () => {
    expect(await ir('/admin/matriculas', 'Recepcion')).toBe('/')
    cleanup()
    expect(await ir('/recepcion/caja', 'Administrador')).toBe('/')
  })

  it('ruta inexistente: App no tiene catch-all (queda sin contenido, sin redirigir)', async () => {
    // Documenta comportamiento actual: no hay <Route path="*">.
    const r = render(
      <MemoryRouter initialEntries={['/no-existe']}><Probe /><App /></MemoryRouter>,
    )
    expect(r.getByTestId('loc').textContent).toBe('/no-existe')
    expect(r.container.textContent).not.toContain('HOME')
  })
})

describe('AuthContext', () => {
  it('useAuth fuera de AuthProvider lanza error', async () => {
    const { useAuth } = await import('../../context/AuthContext')
    const C = () => { useAuth(); return null }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<C />)).toThrow(/AuthProvider/)
    spy.mockRestore()
  })

  it('login guarda sesion y navega segun rol', async () => {
    const { useAuth } = await import('../../context/AuthContext')
    const api = await import('../../services/api')
    const destinos = {
      Administrador: '/admin', Profesor: '/profesor', Recepcion: '/recepcion', Cliente: '/perfil',
      Medico: '/medico', Editor: '/editor', Nutricionista: '/nutricion', Otro: '/',
    }
    for (const [rol, dest] of Object.entries(destinos)) {
      cleanup(); sessionStorage.clear()
      api.authApi.login = vi.fn().mockResolvedValue({ token: 'tok', user: { rol } })
      let ctx
      const C = () => { ctx = useAuth(); return null }
      const r = render(
        <MemoryRouter initialEntries={['/login']}><AuthProvider><Probe /><C /></AuthProvider></MemoryRouter>,
      )
      await ctx.login('1', 'x')
      await waitFor(() => expect(r.getByTestId('loc').textContent).toBe(dest))
      expect(sessionStorage.getItem('token')).toBe('tok')
    }
  })

  it('BUG: sessionStorage.user corrupto rompe el arranque de la app', () => {
    sessionStorage.setItem('user', '{no-json')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<MemoryRouter><AuthProvider><div /></AuthProvider></MemoryRouter>)).toThrow()
    spy.mockRestore()
    sessionStorage.clear()
  })
})
