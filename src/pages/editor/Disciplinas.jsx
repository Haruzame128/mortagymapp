import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Modal from "react-modal";
import Swal from "sweetalert2";
import { disciplinasApi } from "../../services/api";
import PaginacionTabla from "../../components/PaginacionTabla";
import "../../styles/Admin.css";

Modal.setAppElement("#root");

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const FORM_VACIO = {
  nombre: "",
  descripcion: "",
  imagen: "",
};

// Listado de disciplinas del Editor: alta/edición (nombre, descripción,
// imagen principal), imágenes del carrusel y habilitar/deshabilitar.
// Las actividades y sus horarios se gestionan desde "Ver"
// (pages/editor/DisciplinaDetalle.jsx).
export default function Disciplinas() {
  const navigate = useNavigate();
  const [disciplinas, setDisciplinas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paginaActual, setPaginaActual] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  // Modal disciplina
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modoNuevo, setModoNuevo] = useState(false);
  const [disciplinaSeleccionada, setDisciplinaSeleccionada] = useState(null);
  const [formDisciplina, setFormDisciplina] = useState(FORM_VACIO);
  const [imagenFile, setImagenFile] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // Modal imágenes carrusel
  const [modalImagenes, setModalImagenes] = useState(false);
  const [imagenes, setImagenes] = useState([]);
  const [nuevaImagenFile, setNuevaImagenFile] = useState(null);
  const [subiendoImagen, setSubiendoImagen] = useState(false);

  // ── Cargar disciplinas ──────────────────────────────────────────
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

  // ── Paginación ──────────────────────────────────────────────────
  const inicio = (paginaActual - 1) * filasPorPagina;
  const disciplinasPagina = disciplinas.slice(inicio, inicio + filasPorPagina);

  // ── Abrir modal nueva disciplina ────────────────────────────────
  const abrirNueva = () => {
    setModoNuevo(true);
    setDisciplinaSeleccionada(null);
    setFormDisciplina(FORM_VACIO);
    setImagenFile(null);
    setIsModalOpen(true);
  };

  // ── Abrir modal editar disciplina ───────────────────────────────
  const abrirEditar = (d) => {
    setModoNuevo(false);
    setDisciplinaSeleccionada(d);
    setFormDisciplina({
      nombre: d.nombre_d,
      descripcion: d.descripcion_d,
      imagen: d.imagen_d || "",
    });
    setImagenFile(null);
    setIsModalOpen(true);
  };

  // ── Guardar disciplina ──────────────────────────────────────────
  const handleGuardar = async () => {
    if (!formDisciplina.nombre.trim()) {
      Swal.fire("Error", "El nombre es obligatorio", "warning");
      return;
    }
    setGuardando(true);
    try {
      const fd = new FormData();
      fd.append("nombre", formDisciplina.nombre);
      fd.append("descripcion", formDisciplina.descripcion);
      if (imagenFile) fd.append("imagen", imagenFile);

      if (modoNuevo) {
        await disciplinasApi.create(fd);
        Swal.fire("¡Listo!", "Disciplina creada correctamente", "success");
      } else {
        await disciplinasApi.update(disciplinaSeleccionada.id_disciplina, fd);
        Swal.fire("¡Listo!", "Disciplina actualizada correctamente", "success");
      }
      setIsModalOpen(false);
      setImagenFile(null);
      cargarDisciplinas();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  // ── Toggle activo disciplina ────────────────────────────────────
  const handleToggleActivo = (d) => {
    const accion = d.activo_d ? "deshabilitar" : "habilitar";
    const nuevoEstado = !d.activo_d;
    Swal.fire({
      title: `¿${accion.charAt(0).toUpperCase() + accion.slice(1)} disciplina?`,
      text: d.activo_d ? "La disciplina dejará de estar disponible" : "La disciplina volverá a estar disponible",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: d.activo_d ? "#dc3545" : "#198754",
      confirmButtonText: `Sí, ${accion}`,
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await disciplinasApi.toggleActivo(d.id_disciplina, nuevoEstado);
          Swal.fire(nuevoEstado ? "Habilitada" : "Deshabilitada", `La disciplina fue ${nuevoEstado ? "habilitada" : "deshabilitada"}`, "success");
          cargarDisciplinas();
        } catch (err) {
          Swal.fire("Error", err.message, "error");
        }
      }
    });
  };

  // ── Abrir modal imágenes ────────────────────────────────────────
  const abrirImagenes = async (d) => {
    setDisciplinaSeleccionada(d);
    setNuevaImagenFile(null);
    setModalImagenes(true);
    try {
      const data = await disciplinasApi.getImagenes(d.id_disciplina);
      setImagenes(data);
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    }
  };

  // ── Subir imagen al carrusel ────────────────────────────────────
  const handleSubirImagen = async () => {
    if (!nuevaImagenFile) return;
    setSubiendoImagen(true);
    try {
      const fd = new FormData();
      fd.append("imagen", nuevaImagenFile);
      fd.append("orden", imagenes.length);
      await disciplinasApi.addImagen(disciplinaSeleccionada.id_disciplina, fd);
      const data = await disciplinasApi.getImagenes(disciplinaSeleccionada.id_disciplina);
      setImagenes(data);
      setNuevaImagenFile(null);
      document.getElementById("nueva-imagen-carrusel").value = "";
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setSubiendoImagen(false);
    }
  };

  // ── Eliminar imagen del carrusel ────────────────────────────────
  const handleEliminarImagen = (img) => {
    Swal.fire({
      title: "¿Eliminar imagen?",
      text: "Esta acción no se puede deshacer",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await disciplinasApi.deleteImagen(disciplinaSeleccionada.id_disciplina, img.id_imagen);
          setImagenes(prev => prev.filter(i => i.id_imagen !== img.id_imagen));
        } catch (err) {
          Swal.fire("Error", err.message, "error");
        }
      }
    });
  };

  // ── Render ──────────────────────────────────────────────────────
  return (
    <>
      {/* HEADER */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h3>Gestión de Disciplinas</h3>
        <button className="btn btn-admin" onClick={abrirNueva}>
          <i className="ri-add-line"></i> Nueva disciplina
        </button>
      </div>

      {/* TABLA DISCIPLINAS */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-secondary" role="status" />
        </div>
      ) : (
        <div className="table-responsive badges-normal">
          <table className="table table-hover align-middle table-disciplinas">
            <thead className="table-light">
              <tr>
                <th>Nombre</th>
                <th style={{ maxWidth: 260 }}>Descripción</th>
                <th>Activo</th>
                <th className="text-center" style={{ minWidth: 150 }}>Opciones</th>
              </tr>
            </thead>
            <tbody>
              {disciplinasPagina.map((d) => (
                <tr key={d.id_disciplina}>
                  <td>{d.nombre_d}</td>
                  <td className="text-truncate" style={{ maxWidth: 260 }} title={d.descripcion_d}>
                    {d.descripcion_d}
                  </td>
                  <td>
                    <span className={`badge ${d.activo_d ? "bg-success" : "bg-danger"}`}>
                      {d.activo_d ? "Sí" : "No"}
                    </span>
                  </td>
                  <td className="text-center">
                    <div className="d-flex justify-content-center flex-wrap gap-1">
                      <button
                        className="btn btn-sm btn-outline-secondary"
                        title="Ver actividades y horarios"
                        onClick={() => navigate(`/editor/disciplinas/${d.id_disciplina}`)}
                      >
                        <i className="ri-eye-line"></i>
                      </button>
                      <button className="btn btn-sm btn-outline-secondary" title="Imágenes carrusel" onClick={() => abrirImagenes(d)}>
                        <i className="ri-image-2-line"></i>
                      </button>
                      <button className="btn btn-sm btn-outline-secondary" title="Editar" onClick={() => abrirEditar(d)}>
                        <i className="ri-pencil-fill"></i>
                      </button>
                      <button
                        className={`btn btn-sm ${d.activo_d ? "btn-outline-danger" : "btn-outline-success"}`}
                        title={d.activo_d ? "Deshabilitar" : "Habilitar"}
                        onClick={() => handleToggleActivo(d)}
                      >
                        <i className={d.activo_d ? "ri-close-circle-fill" : "ri-checkbox-circle-fill"}></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginacionTabla
        paginaActual={paginaActual}
        setPaginaActual={setPaginaActual}
        filasPorPagina={filasPorPagina}
        setFilasPorPagina={setFilasPorPagina}
        totalItems={disciplinas.length}
      />

      {/* MODAL DISCIPLINA */}
      <Modal isOpen={isModalOpen} onRequestClose={() => setIsModalOpen(false)} contentLabel="Disciplina" className="modal-react" overlayClassName="modal-overlay">
        <div className="modal-header">
          <h5 className="modal-title">{modoNuevo ? "Nueva disciplina" : "Editar disciplina"}</h5>
          <button className="close" onClick={() => setIsModalOpen(false)}><span>&times;</span></button>
        </div>
        <div className="modal-body mt-2">
          <div className="mb-3">
            <label className="form-label">Nombre</label>
            <input className="form-control" value={formDisciplina.nombre}
              onChange={(e) => setFormDisciplina({ ...formDisciplina, nombre: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="form-label">Descripción</label>
            <textarea className="form-control" rows="2" value={formDisciplina.descripcion}
              onChange={(e) => setFormDisciplina({ ...formDisciplina, descripcion: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="form-label d-block">Imagen principal</label>
            <label htmlFor="imagen" className="btn btn-admin">Seleccionar imagen</label>
            <input id="imagen" type="file" className="d-none" accept="image/*"
              onChange={(e) => { const f = e.target.files[0]; if (f) setImagenFile(f); }} />
            {imagenFile && <span className="ms-2 text-muted small">{imagenFile.name}</span>}
            {!imagenFile && formDisciplina.imagen && (
              <span className="ms-2 text-muted small">Imagen actual: {formDisciplina.imagen}</span>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary me-2" onClick={() => setIsModalOpen(false)}>Cancelar</button>
          <button className="btn btn-admin" onClick={handleGuardar} disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </Modal>

      {/* MODAL IMÁGENES CARRUSEL */}
      <Modal isOpen={modalImagenes} onRequestClose={() => setModalImagenes(false)} className="modal-react" overlayClassName="modal-overlay">
        <div className="modal-header">
          <h5 className="modal-title">Imágenes carrusel – {disciplinaSeleccionada?.nombre_d}</h5>
          <button className="close" onClick={() => setModalImagenes(false)}><span>&times;</span></button>
        </div>
        <div className="modal-body mt-2">
          {imagenes.length === 0 ? (
            <p className="text-muted text-center mb-3">No hay imágenes cargadas</p>
          ) : (
            <div className="d-flex flex-wrap gap-2 mb-3">
              {imagenes.map((img) => (
                <div key={img.id_imagen} className="position-relative" style={{ width: 100, height: 100 }}>
                  <img src={`${BASE_URL}${img.imagen}`} alt=""
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 6 }} />
                  <button className="btn btn-danger btn-sm position-absolute top-0 end-0"
                    style={{ padding: "1px 5px", fontSize: 12 }}
                    onClick={() => handleEliminarImagen(img)}>
                    <i className="ri-close-line"></i>
                  </button>
                </div>
              ))}
            </div>
          )}
          <hr />
          <label className="form-label fw-semibold">Agregar imagen</label>
          <div className="d-flex align-items-center gap-2">
            <label htmlFor="nueva-imagen-carrusel" className="btn btn-admin mb-0">Seleccionar imagen</label>
            <input id="nueva-imagen-carrusel" type="file" className="d-none" accept="image/*"
              onChange={(e) => { const f = e.target.files[0]; if (f) setNuevaImagenFile(f); }} />
            {nuevaImagenFile && <span className="text-muted small">{nuevaImagenFile.name}</span>}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary me-2" onClick={() => setModalImagenes(false)}>Cerrar</button>
          <button className="btn btn-admin" onClick={handleSubirImagen} disabled={!nuevaImagenFile || subiendoImagen}>
            {subiendoImagen ? "Subiendo..." : "Subir imagen"}
          </button>
        </div>
      </Modal>
    </>
  );
}
