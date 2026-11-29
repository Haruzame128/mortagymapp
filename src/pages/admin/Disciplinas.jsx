import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Modal from "react-modal";
import { disciplinasApi } from "../../services/api";
//import { tieneConProfesor } from "../../utils/preciosDisciplina";
import PaginacionTabla from "../../components/PaginacionTabla";
import "../../styles/Admin.css";

Modal.setAppElement("#root");

const FORM_VACIO = { nombre: "", descripcion: "" };

// Vista de disciplinas para Administrador — a diferencia de la de Editor
// (pages/editor/Disciplinas.jsx, que edita nombre/descripción/imágenes/
// horarios), acá se listan las disciplinas y desde "Ver" se entra al detalle
// (DisciplinaDetalle.jsx) con sus precios (editables) y actividades.
export default function Disciplinas() {
  const navigate = useNavigate();
  const [disciplinas, setDisciplinas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paginaActual, setPaginaActual] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  const [modalNueva, setModalNueva] = useState(false);
  const [form, setForm] = useState(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);

  const cargarDisciplinas = async () => {
    try {
      setLoading(true);
      const data = await disciplinasApi.getAll();
      setDisciplinas(data);
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargarDisciplinas(); }, []);

  const abrirNueva = () => {
    setForm(FORM_VACIO);
    setModalNueva(true);
  };

  // Alta de disciplina: solo nombre y descripción (la imagen la carga el
  // Editor). El backend la crea activa y con todos los precios en 0.
  const handleGuardarNueva = async () => {
    const nombre = form.nombre.trim();
    if (!nombre) {
      Swal.fire("Error", "El nombre es obligatorio", "warning");
      return;
    }
    const repetida = disciplinas.some((d) => d.nombre_d?.trim().toLowerCase() === nombre.toLowerCase());
    if (repetida) {
      Swal.fire("Error", `Ya existe una disciplina llamada "${nombre}"`, "warning");
      return;
    }

    setGuardando(true);
    try {
      const fd = new FormData();
      fd.append("nombre", nombre);
      fd.append("descripcion", form.descripcion.trim());
      const nueva = await disciplinasApi.create(fd);
      setModalNueva(false);
      cargarDisciplinas();

      // Se crea con precios en 0: ofrecer ir a cargarlos.
      const { isConfirmed } = await Swal.fire({
        title: "¡Disciplina creada!",
        text: "Todavía no tiene precios cargados. ¿Querés cargarlos ahora?",
        icon: "success",
        showCancelButton: true,
        confirmButtonText: "Cargar precios",
        cancelButtonText: "Más tarde",
      });
      if (isConfirmed && nueva?.id_disciplina) navigate(`/admin/disciplinas/${nueva.id_disciplina}`);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo crear la disciplina", "error");
    } finally {
      setGuardando(false);
    }
  };

  // No hay borrado físico de disciplinas: "eliminar" es darla de baja
  // (queda inactiva) y se puede reactivar, igual que alumnos y profesores.
  const handleToggleActivo = (d) => {
    const darDeBaja = d.activo_d;
    Swal.fire({
      title: darDeBaja ? `¿Dar de baja "${d.nombre_d}"?` : `¿Reactivar "${d.nombre_d}"?`,
      text: darDeBaja
        ? "La disciplina dejará de estar disponible. Podés reactivarla después."
        : "La disciplina volverá a estar disponible.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: darDeBaja ? "#dc3545" : "#198754",
      confirmButtonText: darDeBaja ? "Sí, dar de baja" : "Sí, reactivar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        await disciplinasApi.toggleActivo(d.id_disciplina, !darDeBaja);
        Swal.fire(
          "¡Listo!",
          darDeBaja ? "La disciplina fue dada de baja" : "La disciplina fue reactivada",
          "success"
        );
        cargarDisciplinas();
      } catch (err) {
        Swal.fire("Error", err.message || "No se pudo actualizar la disciplina", "error");
      }
    });
  };

  const inicio = (paginaActual - 1) * filasPorPagina;
  const disciplinasPagina = disciplinas.slice(inicio, inicio + filasPorPagina);

  const rangoPrecio = (d) => {
    const valores = [1, 2, 3, 4, 5, 6].map((n) => Number(d[`precio_${n}`]) || 0).filter((v) => v > 0);
    if (valores.length === 0) return "sin precio";
    const min = Math.min(...valores);
    const max = Math.max(...valores);
    return min === max
      ? `$${min.toLocaleString("es-AR")}`
      : `$${min.toLocaleString("es-AR")} – $${max.toLocaleString("es-AR")}`;
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-secondary" role="status" />
      </div>
    );
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h3 className="mb-0">Disciplinas</h3>
        <div className="d-flex gap-2">
          <button className="btn btn-admin" onClick={abrirNueva}>
            <i className="ri-add-line"></i> Nueva disciplina
          </button>
          <button className="btn btn-outline-secondary" onClick={() => navigate("/admin/ejercicios")}>
            <i class="ri-open-arm-fill"></i> Ejercicios
          </button>
        </div>
      </div>

      <div className="table-responsive badges-normal">
        <table className="table table-hover align-middle table-disciplinas">
          <thead className="table-light">
            <tr>
              <th>Nombre</th>
              <th>Activo</th>
              <th>Precio (efectivo)</th>
              <th className="text-center">Opciones</th>
            </tr>
          </thead>
          <tbody>
            {disciplinasPagina.map((d) => (
              <tr key={d.id_disciplina}>
                <td>
                  {d.nombre_d}
                </td>
                <td>
                  <span className={`badge ${d.activo_d ? "bg-success" : "bg-danger"}`}>
                    {d.activo_d ? "Sí" : "No"}
                  </span>
                </td>
                <td>{rangoPrecio(d)}</td>
                <td className="text-center">
                  <div className="btn-group btn-group-sm" role="group">
                    <button
                      className="btn btn-outline-secondary"
                      onClick={() => navigate(`/admin/disciplinas/${d.id_disciplina}`)}
                      title="Ver precios y actividades"
                    >
                      <i className="ri-eye-line"></i>
                    </button>
                    {d.activo_d ? (
                      <button
                        className="btn btn-outline-danger"
                        onClick={() => handleToggleActivo(d)}
                        title="Dar de baja"
                      >
                        <i className="ri-close-circle-fill"></i>
                      </button>
                    ) : (
                      <button
                        className="btn btn-outline-success"
                        onClick={() => handleToggleActivo(d)}
                        title="Reactivar"
                      >
                        <i className="ri-play-circle-fill"></i>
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
        totalItems={disciplinas.length}
      />

      {/* MODAL NUEVA DISCIPLINA */}
      <Modal
        isOpen={modalNueva}
        onRequestClose={() => setModalNueva(false)}
        contentLabel="Nueva disciplina"
        className="modal-react"
        overlayClassName="modal-overlay"
        style={{ content: { maxWidth: 500 } }}
      >
        <div className="modal-header">
          <h5 className="modal-title">Nueva disciplina</h5>
          <button className="close" onClick={() => setModalNueva(false)}><span>&times;</span></button>
        </div>
        <div className="modal-body mt-2">
          <div className="mb-3">
            <label className="form-label">Nombre</label>
            <input
              className="form-control"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              autoFocus
            />
          </div>
          <div className="mb-3">
            <label className="form-label">Descripción</label>
            <textarea
              className="form-control"
              rows="3"
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            />
          </div>
          <small className="text-muted">
            Las fotos se cargan después desde el panel de Editor.
          </small>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary me-2" onClick={() => setModalNueva(false)}>Cancelar</button>
          <button className="btn btn-admin" onClick={handleGuardarNueva} disabled={guardando}>
            {guardando ? "Guardando..." : "Crear disciplina"}
          </button>
        </div>
      </Modal>
    </>
  );
}
