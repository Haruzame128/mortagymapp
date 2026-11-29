import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { disciplinasApi, actividadesApi } from "../../services/api";
//import { tieneConProfesor } from "../../utils/preciosDisciplina";
import PreciosDisciplina from "../../components/admin/PreciosDisciplina";
import PaginacionTabla from "../../components/PaginacionTabla";
import ModalHorariosActividad from "../../components/admin/ModalHorariosActividad";
import ModalActividad from "../../components/admin/ModalActividad";
import "../../styles/Admin.css";

// Detalle de una disciplina para Administrador: precios (editables) y
// actividades, con sus horarios (alta, edición, eliminación, co-profesores).
// Nombre, descripción e imágenes de la disciplina se administran desde el
// panel de Editor.
export default function DisciplinaDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [disciplina, setDisciplina] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actividades, setActividades] = useState([]);
  const [loadingActividades, setLoadingActividades] = useState(true);
  const [paginaActual, setPaginaActual] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);
  const [actividadHorarios, setActividadHorarios] = useState(null); // modal horarios abierto si no es null
  const [actividadEditando, setActividadEditando] = useState(null); // modal editar abierto si no es null
  const [creandoActividad, setCreandoActividad] = useState(false);  // modal "Nueva actividad"

  // No hay endpoint para traer una sola disciplina: se trae la lista y se busca.
  const cargarDisciplina = async () => {
    try {
      const data = await disciplinasApi.getAll();
      const encontrada = data.find((d) => Number(d.id_disciplina) === Number(id));
      if (!encontrada) {
        Swal.fire("Error", "No se encontró la disciplina", "error");
        navigate("/admin/disciplinas");
        return;
      }
      setDisciplina(encontrada);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar la disciplina", "error");
      navigate("/admin/disciplinas");
    } finally {
      setCargando(false);
    }
  };

  const cargarActividades = async () => {
    try {
      setLoadingActividades(true);
      const data = await actividadesApi.getByDisciplina(id);
      setActividades(data);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar las actividades", "error");
    } finally {
      setLoadingActividades(false);
    }
  };

  // "Eliminar": si la actividad tiene inscripciones u horarios, el backend no
  // la borra (perdería el historial) sino que la desactiva.
  const handleEliminarActividad = (a) => {
    Swal.fire({
      title: `¿Eliminar "${a.nombre_a}"?`,
      text: "Si tiene inscripciones u horarios asociados, en vez de borrarse se va a desactivar.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, continuar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        const resp = await actividadesApi.remove(a.id_actividad);
        Swal.fire(resp.desactivado ? "Desactivada" : "¡Listo!", resp.message, resp.desactivado ? "info" : "success");
        cargarActividades();
      } catch (err) {
        Swal.fire("Error", err.message || "No se pudo eliminar la actividad", "error");
      }
    });
  };

  const handleReactivarActividad = async (a) => {
    try {
      await actividadesApi.toggleActivo(a.id_actividad, true);
      Swal.fire("¡Listo!", "La actividad fue reactivada", "success");
      cargarActividades();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo reactivar la actividad", "error");
    }
  };

  useEffect(() => {
    setCargando(true);
    setPaginaActual(1);
    cargarDisciplina();
    cargarActividades();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (cargando) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-secondary" role="status" />
      </div>
    );
  }

  if (!disciplina) return null;

  const inicio = (paginaActual - 1) * filasPorPagina;
  const actividadesPagina = actividades.slice(inicio, inicio + filasPorPagina);

  return (
    <>
      {/* HEADER */}
      <div className="mb-4">
        <button className="btn btn-outline-secondary btn-sm mb-2" onClick={() => navigate("/admin/disciplinas")}>
          <i className="ri-arrow-left-line"></i> Volver
        </button>
        <h3 className="mb-0">
          {disciplina.nombre_d}{" "}
          <span className={`badge ${disciplina.activo_d ? "bg-success" : "bg-secondary"}`}>
            {disciplina.activo_d ? "Activa" : "Inactiva"}
          </span>
        </h3>

      </div>

      {/* PRECIOS */}
      <PreciosDisciplina disciplina={disciplina} onGuardado={cargarDisciplina} />

      {/* ACTIVIDADES */}
      <div className="card admin-card">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Actividades</h5>
            <button className="btn btn-admin" onClick={() => setCreandoActividad(true)}>
              <i className="ri-add-line"></i> Nueva actividad
            </button>
          </div>
          {loadingActividades ? (
            <div className="text-center py-3">
              <div className="spinner-border text-secondary" role="status" />
            </div>
          ) : actividades.length === 0 ? (
            <p className="text-muted mb-0">Esta disciplina todavía no tiene actividades cargadas.</p>
          ) : (
            <>
            <div className="table-responsive badges-normal">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Actividad</th>
                    <th>Profesor</th>
                    <th>Máx. inasistencias</th>
                    <th>Activa</th>
                    <th className="text-center">Opciones</th>
                  </tr>
                </thead>
                <tbody>
                  {actividadesPagina.map((a) => (
                    <tr key={`${a.id_actividad}-${a.id_profesor || "sin"}`}>
                      <td>{a.nombre_a}</td>
                      <td>{a.profesor || <span className="text-muted">Sin asignar</span>}</td>
                      <td>{a.max_inasistencia}</td>
                      <td>
                        <span className={`badge ${a.activo_a ? "bg-success" : "bg-danger"}`}>
                          {a.activo_a ? "Sí" : "No"}
                        </span>
                      </td>
                      <td className="text-center">
                        <div className="btn-group btn-group-sm" role="group">
                          <button className="btn btn-outline-secondary" title="Horarios" onClick={() => setActividadHorarios(a)}>
                            <i className="ri-time-line"></i>
                          </button>
                          <button className="btn btn-outline-secondary" title="Editar" onClick={() => setActividadEditando(a)}>
                            <i className="ri-pencil-fill"></i>
                          </button>
                          {a.activo_a ? (
                            <button className="btn btn-outline-danger" title="Eliminar" onClick={() => handleEliminarActividad(a)}>
                              <i className="ri-delete-bin-line"></i>
                            </button>
                          ) : (
                            <button className="btn btn-outline-success" title="Reactivar" onClick={() => handleReactivarActividad(a)}>
                              <i className="ri-refresh-line"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginacionTabla
              paginaActual={paginaActual}
              setPaginaActual={setPaginaActual}
              filasPorPagina={filasPorPagina}
              setFilasPorPagina={setFilasPorPagina}
              totalItems={actividades.length}
            />
            </>
          )}
        </div>
      </div>

      <ModalHorariosActividad
        isOpen={!!actividadHorarios}
        onClose={() => { setActividadHorarios(null); cargarActividades(); }}
        actividad={actividadHorarios}
      />

      {/* Sin `actividad` el modal crea una nueva; con `actividad`, la edita */}
      <ModalActividad
        isOpen={creandoActividad || !!actividadEditando}
        onClose={() => { setCreandoActividad(false); setActividadEditando(null); }}
        actividad={actividadEditando}
        idDisciplina={disciplina.id_disciplina}
        onGuardado={cargarActividades}
      />
    </>
  );
}
