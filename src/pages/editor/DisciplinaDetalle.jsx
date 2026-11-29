import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Modal from "react-modal";
import Swal from "sweetalert2";
import { disciplinasApi, actividadesApi } from "../../services/api";
import PaginacionTabla from "../../components/PaginacionTabla";
import ModalHorariosActividad from "../../components/admin/ModalHorariosActividad";
import "../../styles/Admin.css";

Modal.setAppElement("#root");

const FORM_ACTIVIDAD_VACIO = {
  nombre: "",
  descripcion: "",
  max_inasistencia: 3,
};

// Detalle de una disciplina para el Editor: sus actividades (alta, edición,
// habilitar/deshabilitar) y la consulta de los horarios de cada actividad
// (solo lectura: los horarios los gestiona el Administrador).
// Los datos de la disciplina en sí (nombre, descripción, imágenes) se editan
// desde el listado (pages/editor/Disciplinas.jsx).
export default function DisciplinaDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [disciplina, setDisciplina] = useState(null);
  const [cargando, setCargando] = useState(true);

  // Actividades
  const [paginaActividades, setPaginaActividades] = useState(1);
  const [filasPorPaginaActividades, setFilasPorPaginaActividades] = useState(10);
  const [actividades, setActividades] = useState([]);
  const [loadingActividades, setLoadingActividades] = useState(true);
  const [modalActividad, setModalActividad] = useState(false);
  const [modoNuevoActividad, setModoNuevoActividad] = useState(false);
  const [actividadSeleccionada, setActividadSeleccionada] = useState(null);
  const [formActividad, setFormActividad] = useState(FORM_ACTIVIDAD_VACIO);
  const [guardandoActividad, setGuardandoActividad] = useState(false);
  const [actividadOriginal, setActividadOriginal] = useState(null);

  // Modal horarios (solo lectura)
  const [actividadHorarios, setActividadHorarios] = useState(null);

  // ── Cargar disciplina (no hay endpoint por id: se busca en la lista) ──
  const cargarDisciplina = async () => {
    try {
      const data = await disciplinasApi.getAll();
      const encontrada = data.find((d) => Number(d.id_disciplina) === Number(id));
      if (!encontrada) {
        Swal.fire("Error", "No se encontró la disciplina", "error");
        navigate("/editor/disciplinas");
        return;
      }
      setDisciplina(encontrada);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar la disciplina", "error");
      navigate("/editor/disciplinas");
    } finally {
      setCargando(false);
    }
  };

  // ── Cargar actividades de la disciplina ─────────────────────────
  const cargarActividades = async () => {
    setLoadingActividades(true);
    try {
      const data = await actividadesApi.getByDisciplina(id);
      setActividades(data);
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setLoadingActividades(false);
    }
  };

  useEffect(() => {
    setCargando(true);
    setPaginaActividades(1);
    cargarDisciplina();
    cargarActividades();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ── Abrir modal nueva actividad ─────────────────────────────────
  const abrirNuevaActividad = () => {
    setModoNuevoActividad(true);
    setActividadSeleccionada(null);
    setFormActividad(FORM_ACTIVIDAD_VACIO);
    setActividadOriginal(null);
    setModalActividad(true);
  };

  // ── Abrir modal editar actividad ────────────────────────────────
  const abrirEditarActividad = (a) => {
    setModoNuevoActividad(false);
    setActividadSeleccionada(a);
    const form = {
      nombre: a.nombre_a,
      descripcion: a.descripcion_a || "",
      max_inasistencia: a.max_inasistencia,
    };
    setFormActividad(form);
    setActividadOriginal(form);
    setModalActividad(true);
  };

  // ── Guardar actividad ───────────────────────────────────────────
  const handleGuardarActividad = async () => {
    const nombre = formActividad.nombre.trim();

    if (!nombre) {
      Swal.fire("Error", "El nombre es obligatorio", "warning");
      return;
    }
    if (nombre.length < 3) {
      Swal.fire("Error", "El nombre debe tener al menos 3 caracteres", "warning");
      return;
    }
    if (isNaN(formActividad.max_inasistencia) || Number(formActividad.max_inasistencia) < 0) {
      Swal.fire("Error", "El máximo de inasistencias debe ser un número válido", "warning");
      return;
    }

    setGuardandoActividad(true);
    try {
      if (modoNuevoActividad) {
        await actividadesApi.create({
          id_disciplina: disciplina.id_disciplina,
          nombre: nombre,
          descripcion: formActividad.descripcion.trim(),
          max_inasistencia: Number(formActividad.max_inasistencia),
        });
        Swal.fire("¡Listo!", "Actividad creada correctamente", "success");
      } else {
        await actividadesApi.update(actividadSeleccionada.id_actividad, {
          nombre: nombre,
          descripcion: formActividad.descripcion.trim(),
          max_inasistencia: Number(formActividad.max_inasistencia),
        });
        Swal.fire("¡Listo!", "Actividad actualizada correctamente", "success");
      }
      setModalActividad(false);
      setActividadOriginal(null);
      cargarActividades();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setGuardandoActividad(false);
    }
  };

  // ── Toggle activo actividad ─────────────────────────────────────
  const handleToggleActividad = (a) => {
    const accion = a.activo_a ? "deshabilitar" : "habilitar";
    const nuevoEstado = !a.activo_a;
    Swal.fire({
      title: `¿${accion.charAt(0).toUpperCase() + accion.slice(1)} actividad?`,
      text: a.activo_a ? "La actividad dejará de estar disponible" : "La actividad volverá a estar disponible",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: a.activo_a ? "#dc3545" : "#198754",
      confirmButtonText: `Sí, ${accion}`,
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await actividadesApi.toggleActivo(a.id_actividad, nuevoEstado);
          Swal.fire(
            nuevoEstado ? "Habilitada" : "Deshabilitada",
            `La actividad fue ${nuevoEstado ? "habilitada" : "deshabilitada"}`,
            "success"
          );
          cargarActividades();
        } catch (err) {
          Swal.fire("Error", err.message, "error");
        }
      }
    });
  };

  if (cargando) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-secondary" role="status" />
      </div>
    );
  }

  if (!disciplina) return null;

  const inicioAct = (paginaActividades - 1) * filasPorPaginaActividades;
  const actividadesPagina = actividades.slice(inicioAct, inicioAct + filasPorPaginaActividades);

  // ── Render ──────────────────────────────────────────────────────
  return (
    <>
      {/* HEADER */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <button className="btn btn-outline-secondary btn-sm mb-2" onClick={() => navigate("/editor/disciplinas")}>
            <i className="ri-arrow-left-line"></i> Volver
          </button>
          <h3 className="mb-0">
            {disciplina.nombre_d}{" "}
            <span className={`badge ${disciplina.activo_d ? "bg-success" : "bg-secondary"}`}>
              {disciplina.activo_d ? "Activa" : "Inactiva"}
            </span>
          </h3>
          {disciplina.descripcion_d && <small className="text-muted">{disciplina.descripcion_d}</small>}
        </div>
      </div>

      {/* ACTIVIDADES */}
      <div className="card admin-card">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="mb-0">Actividades</h5>
            </div>
            <button className="btn btn-admin" onClick={abrirNuevaActividad}>
              <i className="ri-add-line"></i> Nueva actividad
            </button>
          </div>

          {loadingActividades ? (
            <div className="text-center py-3">
              <div className="spinner-border text-secondary" role="status" />
            </div>
          ) : (
            <>
              <div className="table-responsive badges-normal">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Nombre</th>
                      <th>Profesor</th>
                      <th>Cupos</th>
                      <th>Activo</th>
                      <th className="text-center" style={{ minWidth: 150 }}>Opciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {actividadesPagina.length === 0 ? (
                      <tr><td colSpan="5" className="text-center text-muted">No hay actividades cargadas</td></tr>
                    ) : (
                      actividadesPagina.map((a) => (
                        <tr key={`${a.id_actividad}-${a.id_profesor || 'sin'}`}>
                          <td>{a.nombre_a}</td>
                          <td>{a.profesor || <span className="text-muted">Sin asignar</span>}</td>
                          <td>
                            {Number(a.cupo_maximo) > 0 ? (
                              <span className={`badge ${Number(a.cupo_ocupado) >= Number(a.cupo_maximo) ? "bg-danger" : "bg-secondary"}`}>
                                {a.cupo_ocupado}/{a.cupo_maximo}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td>
                            <span className={`badge ${a.activo_a ? "bg-success" : "bg-danger"}`}>
                              {a.activo_a ? "Sí" : "No"}
                            </span>
                          </td>
                          <td className="text-center">
                            <div className="d-flex justify-content-center flex-wrap gap-1">
                              <button className="btn btn-sm btn-outline-secondary" title="Horarios" onClick={() => setActividadHorarios(a)}>
                                <i className="ri-time-line"></i>
                              </button>
                              <button className="btn btn-sm btn-outline-secondary" title="Editar" onClick={() => abrirEditarActividad(a)}>
                                <i className="ri-pencil-fill"></i>
                              </button>
                              <button
                                className={`btn btn-sm ${a.activo_a ? "btn-outline-danger" : "btn-outline-success"}`}
                                title={a.activo_a ? "Deshabilitar" : "Habilitar"}
                                onClick={() => handleToggleActividad(a)}
                              >
                                <i className={a.activo_a ? "ri-close-circle-fill" : "ri-checkbox-circle-fill"}></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <PaginacionTabla
                paginaActual={paginaActividades}
                setPaginaActual={setPaginaActividades}
                filasPorPagina={filasPorPaginaActividades}
                setFilasPorPagina={setFilasPorPaginaActividades}
                totalItems={actividades.length}
              />
            </>
          )}
        </div>
      </div>

      {/* MODAL ACTIVIDAD */}
      <Modal isOpen={modalActividad} onRequestClose={() => setModalActividad(false)} className="modal-react" overlayClassName="modal-overlay">
        <div className="modal-header">
          <h5 className="modal-title">{modoNuevoActividad ? "Nueva actividad" : "Editar actividad"}</h5>
          <button className="close" onClick={() => setModalActividad(false)}><span>&times;</span></button>
        </div>
        <div className="modal-body mt-2">
          <div className="mb-3">
            <label className="form-label">Nombre <span className="text-danger">*</span></label>
            <input
              className={`form-control ${formActividad.nombre.trim().length > 0 && formActividad.nombre.trim().length < 3 ? "is-invalid" : ""}`}
              value={formActividad.nombre}
              maxLength={100}
              onChange={(e) => setFormActividad({ ...formActividad, nombre: e.target.value })}
            />
            {formActividad.nombre.trim().length > 0 && formActividad.nombre.trim().length < 3 && (
              <div className="invalid-feedback">Mínimo 3 caracteres</div>
            )}
          </div>
          <div className="mb-3">
            <label className="form-label">Descripción</label>
            <textarea
              className="form-control"
              rows="2"
              maxLength={300}
              value={formActividad.descripcion}
              onChange={(e) => setFormActividad({ ...formActividad, descripcion: e.target.value })}
            />
            <div className="form-text text-end">{formActividad.descripcion.length}/300</div>
          </div>
          <div className="mb-3">
            <label className="form-label">Máximo de inasistencias <span className="text-danger">*</span></label>
            <input
              type="number"
              className="form-control"
              min="0"
              max="99"
              value={formActividad.max_inasistencia}
              onChange={(e) => setFormActividad({ ...formActividad, max_inasistencia: parseInt(e.target.value) || 0 })}
            />
            <div className="form-text">Cantidad de faltas permitidas antes de dar de baja al alumno</div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary me-2" onClick={() => setModalActividad(false)}>Cancelar</button>
          <button
            className="btn btn-admin"
            onClick={handleGuardarActividad}
            disabled={
              guardandoActividad ||
              formActividad.nombre.trim().length < 3 ||
              (!modoNuevoActividad && actividadOriginal && (
                formActividad.nombre.trim() === actividadOriginal.nombre.trim() &&
                formActividad.descripcion.trim() === actividadOriginal.descripcion.trim() &&
                Number(formActividad.max_inasistencia) === Number(actividadOriginal.max_inasistencia)
              ))
            }
          >
            {guardandoActividad ? "Guardando..." : modoNuevoActividad ? "Crear actividad" : "Guardar cambios"}
          </button>
        </div>
      </Modal>

      <ModalHorariosActividad
        isOpen={!!actividadHorarios}
        onClose={() => setActividadHorarios(null)}
        actividad={actividadHorarios}
        soloLectura
      />
    </>
  );
}
