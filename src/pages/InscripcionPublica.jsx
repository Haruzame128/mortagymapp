import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { publicoApi } from "../services/api";
import { PREGUNTAS_CLINICA, FORM_VACIO_CLINICA, armarFichaMedicaPayload } from "../utils/fichaMedica";
import logo from "../assets/logo_sf.png";

// Formulario público de inscripción (sin login), al que se entra solo con el
// link que incluye el token (?t=...). Lo completa el adulto responsable con
// los datos del chico/a; queda dado de alta como cliente sin disciplinas y
// después en recepción se descarga la ficha PDF para firmar.

const DATOS_NINO = { apellidoNombre: "", dni: "", fechaNacimiento: "", direccion: "" };
const DATOS_TUTOR = { tutorNombre: "", tutorDni: "", tutorParentesco: "", telefono: "", telefonoEmergencia: "" };
const PARENTESCOS = ["Madre", "Padre", "Tutor/a", "Abuelo/a", "Otro"];

const soloDigitos = (v) => String(v || "").replace(/\D/g, "");
const hoy = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD local

function validar(f) {
  const e = {};
  if (!f.apellidoNombre.trim()) e.apellidoNombre = "Completá el nombre y apellido";
  if (!/^\d{7,8}$/.test(soloDigitos(f.dni))) e.dni = "DNI inválido (7 u 8 números)";
  if (!f.fechaNacimiento) e.fechaNacimiento = "Completá la fecha de nacimiento";
  else if (f.fechaNacimiento > hoy()) e.fechaNacimiento = "La fecha no puede ser futura";
  if (!f.tutorNombre.trim()) e.tutorNombre = "Completá tu nombre y apellido";
  if (!/^\d{7,8}$/.test(soloDigitos(f.tutorDni))) e.tutorDni = "DNI inválido (7 u 8 números)";
  else if (soloDigitos(f.tutorDni) === soloDigitos(f.dni)) e.tutorDni = "Tiene que ser tu DNI, no el del chico/a";
  if (!f.tutorParentesco) e.tutorParentesco = "Elegí el parentesco";
  if (!/^\d{6,15}$/.test(soloDigitos(f.telefono))) e.telefono = "Teléfono inválido (solo números, con característica)";
  if (f.telefonoEmergencia && !/^\d{6,15}$/.test(soloDigitos(f.telefonoEmergencia))) e.telefonoEmergencia = "Teléfono inválido";
  if (!f.declaracion) e.declaracion = "Tenés que aceptar la declaración para enviar";
  return e;
}

export default function InscripcionPublica() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("t") || "";

  const [estado, setEstado] = useState("cargando"); // cargando | invalido | form | listo
  const [mensajeLink, setMensajeLink] = useState("");
  const [form, setForm] = useState({ ...DATOS_NINO, ...DATOS_TUTOR, ...FORM_VACIO_CLINICA, declaracion: false });
  const [errores, setErrores] = useState({});
  const [errorEnvio, setErrorEnvio] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [inscripto, setInscripto] = useState("");

  useEffect(() => {
    document.title = "Inscripción — Morta Gym";
    if (!token) { setMensajeLink("El link de inscripción no es válido."); setEstado("invalido"); return; }
    publicoApi.estadoInscripcion(token)
      .then(() => setEstado("form"))
      .catch((err) => { setMensajeLink(err.message || "El link de inscripción no es válido."); setEstado("invalido"); });
  }, [token]);

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errores[name]) setErrores((prev) => ({ ...prev, [name]: undefined }));
  };
  const onChange = (e) => set(e.target.name, e.target.type === "checkbox" ? e.target.checked : e.target.value);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorEnvio("");
    const errs = validar(form);
    setErrores(errs);
    if (Object.keys(errs).length) {
      const primero = document.querySelector(`[name="${Object.keys(errs)[0]}"]`);
      primero?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const ficha = armarFichaMedicaPayload(form);
    ficha.altura = form.altura ? Number(form.altura) : null;
    ficha.peso = form.peso ? Number(form.peso) : null;

    setEnviando(true);
    try {
      const r = await publicoApi.inscribir({
        token,
        dni: Number(soloDigitos(form.dni)),
        nombre_apellido: form.apellidoNombre.trim(),
        fecha_nac: form.fechaNacimiento,
        direccion: form.direccion.trim(),
        telefono: soloDigitos(form.telefono),
        tel_emergencia: soloDigitos(form.telefonoEmergencia),
        tutor_nombre: form.tutorNombre.trim(),
        tutor_dni: Number(soloDigitos(form.tutorDni)),
        tutor_parentesco: form.tutorParentesco,
        declaracion: true,
        ficha_medica: ficha,
      });
      setInscripto(r.nombre_apellido);
      setEstado("listo");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrorEnvio(err.message || "No se pudo enviar. Probá de nuevo en unos minutos.");
    } finally {
      setEnviando(false);
    }
  };

  // Para hermanos: limpia los datos del chico/a y la salud, conserva los del adulto.
  const inscribirOtro = () => {
    setForm((prev) => ({
      ...prev, ...DATOS_NINO, ...FORM_VACIO_CLINICA, direccion: prev.direccion, declaracion: false,
    }));
    setErrores({});
    setEstado("form");
    window.scrollTo({ top: 0 });
  };

  const campo = (name, label, props = {}) => (
    <div className={props.col || "col-12"}>
      <label className="form-label" htmlFor={name}>{label}{props.opcional && <span className="text-muted small"> (opcional)</span>}</label>
      <input id={name} name={name} className={`form-control form-control-lg ${errores[name] ? "is-invalid" : ""}`}
        value={form[name]} onChange={onChange} type={props.type || "text"}
        inputMode={props.inputMode} placeholder={props.placeholder} max={props.max} autoComplete={props.autoComplete || "off"} />
      {errores[name] && <div className="invalid-feedback">{errores[name]}</div>}
    </div>
  );

  return (
    <div className="min-vh-100 bg-light py-4 px-3">
      <div className="mx-auto" style={{ maxWidth: 640 }}>
        <div className="text-center mb-4">
          <img src={logo} alt="" style={{ height: 64 }} />
          <h1 className="h4 fw-bold mt-2 mb-1">Inscripción</h1>
          <p className="text-muted mb-0">Completá los datos del chico/a. Te lleva unos 5 minutos.</p>
        </div>

        {estado === "cargando" && (
          <div className="text-center py-5"><div className="spinner-border text-secondary" role="status" /></div>
        )}

        {estado === "invalido" && (
          <div className="card shadow-sm"><div className="card-body text-center py-5">
            <i className="ri-link-unlink-m fs-1 text-secondary"></i>
            <p className="fs-5 mt-2 mb-1">{mensajeLink}</p>
            <p className="text-muted mb-0">Pedí el link actualizado o acercate a recepción.</p>
          </div></div>
        )}

        {estado === "listo" && (
          <div className="card shadow-sm"><div className="card-body text-center py-5">
            <i className="ri-checkbox-circle-fill fs-1 text-success"></i>
            <p className="fs-5 fw-semibold mt-2 mb-1">¡Listo! {inscripto} quedó registrado/a.</p>
            <p className="text-muted">
              El último paso es <strong>firmar la ficha en el gimnasio</strong>: cuando vengas, avisá en recepción
              y te la damos impresa.
            </p>
            <button type="button" className="btn btn-outline-primary btn-lg mt-2" onClick={inscribirOtro}>
              <i className="ri-user-add-line me-1"></i> Inscribir a otro hijo/a
            </button>
          </div></div>
        )}

        {estado === "form" && (
          <form onSubmit={handleSubmit} noValidate>
            <div className="card shadow-sm mb-3"><div className="card-body">
              <h2 className="h5 fw-bold mb-3"><i className="ri-user-smile-line me-1"></i> Datos del chico/a</h2>
              <div className="row g-3">
                {campo("apellidoNombre", "Apellido y nombre", { autoComplete: "off" })}
                {campo("dni", "DNI", { col: "col-sm-6", inputMode: "numeric", placeholder: "Sin puntos" })}
                {campo("fechaNacimiento", "Fecha de nacimiento", { col: "col-sm-6", type: "date", max: hoy() })}
                {campo("direccion", "Dirección", { opcional: true, autoComplete: "street-address" })}
              </div>
            </div></div>

            <div className="card shadow-sm mb-3"><div className="card-body">
              <h2 className="h5 fw-bold mb-1"><i className="ri-parent-line me-1"></i> Tus datos (adulto responsable)</h2>
              <p className="text-muted small mb-3">Sos quien va a firmar la ficha en el gimnasio.</p>
              <div className="row g-3">
                {campo("tutorNombre", "Apellido y nombre", { autoComplete: "name" })}
                {campo("tutorDni", "DNI", { col: "col-sm-6", inputMode: "numeric", placeholder: "Sin puntos" })}
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="tutorParentesco">Parentesco</label>
                  <select id="tutorParentesco" name="tutorParentesco"
                    className={`form-select form-select-lg ${errores.tutorParentesco ? "is-invalid" : ""}`}
                    value={form.tutorParentesco} onChange={onChange}>
                    <option value="">Elegir…</option>
                    {PARENTESCOS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  {errores.tutorParentesco && <div className="invalid-feedback">{errores.tutorParentesco}</div>}
                </div>
                {campo("telefono", "Teléfono / WhatsApp", { col: "col-sm-6", type: "tel", inputMode: "tel", placeholder: "Ej: 3815551234", autoComplete: "tel" })}
                {campo("telefonoEmergencia", "Otro teléfono de emergencia", { col: "col-sm-6", type: "tel", inputMode: "tel", opcional: true })}
              </div>
            </div></div>

            <div className="card shadow-sm mb-3"><div className="card-body">
              <h2 className="h5 fw-bold mb-1"><i className="ri-heart-pulse-line me-1"></i> Salud del chico/a</h2>
              <p className="text-muted small mb-3">Marcá lo que corresponda. Es para que los profes sepan cómo cuidarlo/a.</p>
              <div className="row g-3 mb-3">
                <div className="col-4">
                  <label className="form-label" htmlFor="altura">Altura (m)</label>
                  <input id="altura" name="altura" type="number" step="0.01" inputMode="decimal" className="form-control"
                    placeholder="1.10" value={form.altura} onChange={onChange} />
                </div>
                <div className="col-4">
                  <label className="form-label" htmlFor="peso">Peso (kg)</label>
                  <input id="peso" name="peso" type="number" step="0.1" inputMode="decimal" className="form-control"
                    placeholder="20" value={form.peso} onChange={onChange} />
                </div>
                <div className="col-4">
                  <label className="form-label" htmlFor="grupoSanguineo">Grupo sang.</label>
                  <select id="grupoSanguineo" name="grupoSanguineo" className="form-select" value={form.grupoSanguineo} onChange={onChange}>
                    <option value="">No sé</option>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>
              <div className="list-group">
                {PREGUNTAS_CLINICA.map(([name, label, detalle]) => (
                  <div className="list-group-item py-2" key={name}>
                    <div className="form-check form-switch mb-0">
                      <input className="form-check-input" type="checkbox" role="switch" id={name} name={name}
                        checked={form[name]} onChange={onChange} />
                      <label className="form-check-label w-100" htmlFor={name}>{label}</label>
                    </div>
                    {form[name] && (
                      <input type="text" className="form-control form-control-sm mt-2" name={detalle}
                        placeholder="Contanos un poco más (opcional)" maxLength={255}
                        value={form[detalle]} onChange={onChange} />
                    )}
                  </div>
                ))}
              </div>
            </div></div>

            <div className="card shadow-sm mb-3"><div className="card-body">
              <div className="form-check">
                <input className={`form-check-input ${errores.declaracion ? "is-invalid" : ""}`} type="checkbox"
                  id="declaracion" name="declaracion" checked={form.declaracion} onChange={onChange} />
                <label className="form-check-label" htmlFor="declaracion">
                  Declaro que soy el adulto responsable del chico/a y que los datos cargados son verdaderos.
                </label>
                {errores.declaracion && <div className="invalid-feedback">{errores.declaracion}</div>}
              </div>
            </div></div>

            {errorEnvio && <div className="alert alert-danger">{errorEnvio}</div>}

            <button type="submit" className="btn btn-success btn-lg w-100 mb-4" disabled={enviando}>
              {enviando
                ? <><span className="spinner-border spinner-border-sm me-2" role="status" /> Enviando…</>
                : "Enviar inscripción"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
