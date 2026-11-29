import { useState } from "react";
import { NavLink, Link } from 'react-router-dom'
import logo from '../assets/logo_sf.png'
import fondo from '../assets/fondo-gradiente.jpg'
import { BsBoxArrowInRight, BsSpeedometer2, BsBoxArrowRight } from "react-icons/bs";
import { useAuth } from '../context/AuthContext'
import '../styles/Header.css'

// A dónde lleva el botón según el rol y cómo se llama — así ningún rol nuevo
// se queda sin botón por caer en un else vacío. El personal ve "Panel";
// clientes y profesores, que entran a su perfil, ven "Perfil".
const LABEL_PANEL = 'Panel'
const LABEL_PERFIL = 'Perfil'

const HOME_POR_ROL = {
  Administrador: { to: '/admin', label: LABEL_PANEL },
  Cliente: { to: '/perfil', label: LABEL_PERFIL },
  Profesor: { to: '/profesor/perfil', label: LABEL_PERFIL },
  Recepcion: { to: '/recepcion', label: LABEL_PANEL },
  Medico: { to: '/medico', label: LABEL_PANEL },
  Editor: { to: '/editor', label: LABEL_PANEL },
  Nutricionista: { to: '/nutricion', label: LABEL_PANEL },
}

export default function Navbar({ tipoBanner = "normal" }) {

  const [menuAbierto, setMenuAbierto] = useState(false);
  const cerrarMenu = () => setMenuAbierto(false);
  const { user, logout } = useAuth();

  const handleLogout = () => {
    cerrarMenu();
    logout();
  };

  return (
    <>
      <nav className="navbar navbar-expand-lg custom-navbar shadow-sm">
        <div className="container-fluid mx-2">
          {tipoBanner === "normal" || tipoBanner === "alternativo" && (
            <Link className="navbar-brand header-title" to="/">
              <img src={logo} alt="Morta Gym logo" height="85" className="me-2" />
            </Link>
          )}

          <button
            className="navbar-toggler custom-toggler ms-auto"
            type="button"
            aria-expanded={menuAbierto}
            aria-label="Toggle navigation"
            onClick={() => setMenuAbierto(!menuAbierto)}
          >
            <i className="ri-menu-line"></i>
          </button>

          <div className={`py-2 collapse navbar-collapse ${menuAbierto ? "show" : "py-2"}`} id="mainNav">
            <ul className="navbar-nav ms-auto align-items-center">
              <li className="nav-item"><NavLink className="nav-link" to="/" onClick={cerrarMenu}>Inicio</NavLink></li>
              <li className="nav-item"><NavLink className="nav-link" to="/actividades" onClick={cerrarMenu}>Disciplinas</NavLink></li>
              <li className="nav-item"><NavLink className="nav-link" to="/horarios" onClick={cerrarMenu}>Horarios</NavLink></li>

              {!user ? (
                // No logueado → Ingresar
                <li className="nav-item">
                  <NavLink className="nav-link nav-btn px-4" to="/login" onClick={cerrarMenu}>
                    <BsBoxArrowInRight className="me-2" /> Ingresar
                  </NavLink>
                </li>
              ) : (
                // Logueado → botón Panel/Perfil (lleva a la pantalla de su rol) + Salir
                <>
                  {HOME_POR_ROL[user.rol] && (
                    <li className="nav-item ms-2">
                      <NavLink className="nav-link nav-btn px-4" to={HOME_POR_ROL[user.rol].to} onClick={cerrarMenu}>
                        <BsSpeedometer2 className="me-2" /> {HOME_POR_ROL[user.rol].label}
                      </NavLink>
                    </li>
                  )}
                  <li className="nav-item ms-2">
                    <button className="nav-link nav-btn-outline px-3" onClick={handleLogout}>
                      <BsBoxArrowRight className="me-2" /> Salir
                    </button>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </nav>

      {tipoBanner === "normal" && (
        <section className="banner-section">
          <h2 className="banner-text fst-italic fw-bold">
            Si lo crees lo creas, <br /> el cambio comienza en vos
          </h2>
        </section>
      )}

      {tipoBanner === "alternativo" && (
        <section className="banner-alt position-relative">
          <img src={fondo} alt="Banner alternativo" className="w-100 banner-img" />
          <h1 className="banner-alt-text fst-italic fw-bold">
            {user?.nombre || 'Mi Perfil'}
          </h1>
        </section>
      )}
    </>
  )
}