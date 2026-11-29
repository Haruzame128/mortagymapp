import { useState, useEffect, useMemo } from "react";
import Modal from "react-modal";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { ejerciciosApi, categoriasEjercicioApi } from "../../services/api";
import PaginacionTabla from "../../components/PaginacionTabla";
import "../../styles/Admin.css";

Modal.setAppElement("#root");

const FORM_VACIO = { nombre: "", id_categoria: "" };
const NUEVA_CATEGORIA = "__nueva__";

export default function Ejercicios() {
  const navigate = useNavigate();
  const [ejercicios, setEjercicios] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [buscar, setBuscar] = useState("");
  const [paginaActual, setPaginaActual] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState(null); // null = alta
  const [form, setForm] = useState(FORM_VACIO);
  const [categoriaModo, setCategoriaModo] = useState("existente"); // "existente" | "nueva"
  const [nuevaCategoriaNombre, setNuevaCategoriaNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [eliminandoCategoria, setEliminandoCategoria] = useState(false);

  const cargarTodo = async () => {
    try {
      setCargando(true);
      const [dataEjercicios, dataCategorias] = await Promise.all([
        ejerciciosApi.getAll(),
        categoriasEjercicioApi.getAll(),
      ]);
      setEjercicios(dataEjercicios);
      setCategorias(dataCategorias);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar los ejercicios", "error");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarTodo(); }, []);

  const ejerciciosFiltrados = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    if (!texto) return ejercicios;
    return ejercicios.filter(
      (e) => e.nombre_e.toLowerCase().includes(texto) || e.categoria_e.toLowerCase().includes(texto),
    );
  }, [ejercicios, buscar]);

  const inicio = (paginaActual - 1) * filasPorPagina;
  const ejerciciosPagina = ejerciciosFiltrados.slice(inicio, inicio + filasPorPagina);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(FORM_VACIO);
    setNuevaCategoriaNombre("");
    setCategoriaModo(categorias.length > 0 ? "existente" : "nueva");
    setModalAbierto(true);
  };

  const abrirEditar = (e) => {
    setEditando(e);
    setForm({ nombre: e.nombre_e, id_categoria: Number(e.id_categoria) });
    setNuevaCategoriaNombre("");
    setCategoriaModo("existente");
    setModalAbierto(true);
  };

  const handleCategoriaSelect = (valor) => {
    if (valor === NUEVA_CATEGORIA) {
      setCategoriaModo("nueva");
      setForm({ ...form, id_categoria: "" });
    } else {
      setForm({ ...form, id_categoria: valor ? Number(valor) : "" });
    }
  };

  const categoriaElegida = categoriaModo === "nueva" ? nuevaCategoriaNombre.trim() : form.id_categoria;

  const handleGuardar = async () => {
    if (!form.nombre.trim() || !categoriaElegida) {
      Swal.fire("Error", "El nombre y la categoría son obligatorios", "warning");
      return;
    }
    setGuardando(true);
    try {
      let id_categoria = form.id_categoria;
      if (categoriaModo === "nueva") {
        const nuevaCategoria = await categoriasEjercicioApi.create(nuevaCategoriaNombre.trim());
        id_categoria = nuevaCategoria.id_categoria;
      }

      const data = { nombre: form.nombre.trim(), id_categoria };
      if (editando) {
        await ejerciciosApi.update(editando.id_ejercicio, data);
      } else {
        await ejerciciosApi.create(data);
      }
      Swal.fire("¡Listo!", "Ejercicio guardado correctamente", "success");
      setModalAbierto(false);
      cargarTodo();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo guardar el ejercicio", "error");
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = (e) => {
    Swal.fire({
      title: `¿Eliminar "${e.nombre_e}"?`,
      text: "Si ya está usado en alguna rutina, en vez de borrarlo se va a desactivar.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, continuar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        const resp = await ejerciciosApi.remove(e.id_ejercicio);
        Swal.fire(resp.desactivado ? "Desactivado" : "¡Listo!", resp.message, resp.desactivado ? "info" : "success");
        cargarTodo();
      } catch (err) {
        Swal.fire("Error", err.message || "No se pudo eliminar el ejercicio", "error");
      }
    });
  };

  const handleToggleActivo = async (e) => {
    try {
      await ejerciciosApi.toggleActivo(e.id_ejercicio, !e.activo_e);
      cargarTodo();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo actualizar el ejercicio", "error");
    }
  };

  const handleEliminarCategoria = () => {
    const categoria = categorias.find((c) => Number(c.id_categoria) === Number(form.id_categoria));
    if (!categoria) return;
    Swal.fire({
      title: `¿Eliminar la categoría "${categoria.nombre_categoria}"?`,
      text: "Se borran todos sus ejercicios. Los que ya estén usados en alguna rutina se desactivan en vez de borrarse (y en ese caso la categoría se mantiene).",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      setEliminandoCategoria(true);
      try {
        const resp = await categoriasEjercicioApi.remove(categoria.id_categoria);
        Swal.fire("¡Listo!", resp.message, "success");
        setForm({ ...form, id_categoria: "" });
        cargarTodo();
      } catch (err) {
        Swal.fire("No se pudo eliminar del todo", err.message || "No se pudo eliminar la categoría", "warning");
        cargarTodo();
      } finally {
        setEliminandoCategoria(false);
      }
    });
  };

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          {/* Ejercicios no está en el menú: se entra desde Disciplinas */}
          <button className="btn btn-outline-secondary btn-sm mb-2" onClick={() => navigate("/admin/disciplinas")}>
            <i className="ri-arrow-left-line"></i> Volver
          </button>
          <h3 className="mb-0">Ejercicios</h3>
        </div>
        <button className="btn btn-admin btn-sm" onClick={abrirNuevo}>
          <i className="ri-add-line"></i> Nuevo ejercicio
        </button>
      </div>

      <div className="card admin-card mb-3">
        <div className="card-body">
          <div className="row g-3 align-items-end">
            <div className="col-md-8">
              <label className="form-label small">Buscar</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Nombre o categoría"
                value={buscar}
                onChange={(e) => {
                  setBuscar(e.target.value);
                  setPaginaActual(1);
                }}
              />
            </div>
            <div className="col-md-4 d-flex align-items-center justify-content-md-end">
              <label className="form-label small me-2 mb-0">Registros por página:</label>
              <select
                className="form-select form-select-sm"
                style={{ width: "auto" }}
                value={filasPorPagina}
                onChange={(e) => {
                  setFilasPorPagina(Number(e.target.value));
                  setPaginaActual(1);
                }}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="table-responsive">
        <table className="table table-hover align-middle">
          <thead className="table-light">
            <tr>
              <th>Categoría</th>
              <th>Nombre</th>
              <th className="text-center">Estado</th>
              <th className="text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan="4" className="text-center py-4">Cargando...</td></tr>
            ) : ejerciciosFiltrados.length === 0 ? (
              <tr><td colSpan="4" className="text-center py-4">No hay ejercicios para mostrar</td></tr>
            ) : (
              ejerciciosPagina.map((e) => (
                <tr key={e.id_ejercicio} className={!e.activo_e ? "text-muted" : ""}>
                  <td>{e.categoria_e}</td>
                  <td>{e.nombre_e}</td>
                  <td className="text-center">
                    <span className={`badge ${e.activo_e ? "bg-success" : "bg-secondary"}`}>
                      {e.activo_e ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="text-center">
                    <div className="btn-group btn-group-sm">
                      <button className="btn btn-outline-secondary" title="Editar" onClick={() => abrirEditar(e)}>
                        <i className="ri-pencil-fill"></i>
                      </button>
                      {e.activo_e ? (
                        <button className="btn btn-outline-danger" title="Eliminar" onClick={() => handleEliminar(e)}>
                          <i className="ri-delete-bin-line"></i>
                        </button>
                      ) : (
                        <button className="btn btn-outline-success" title="Reactivar" onClick={() => handleToggleActivo(e)}>
                          <i className="ri-refresh-line"></i>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginacionTabla
        paginaActual={paginaActual}
        setPaginaActual={setPaginaActual}
        filasPorPagina={filasPorPagina}
        setFilasPorPagina={setFilasPorPagina}
        totalItems={ejerciciosFiltrados.length}
        mostrarSelector={false}
      />

      {/* MODAL EJERCICIO */}
      <Modal
        isOpen={modalAbierto}
        onRequestClose={() => setModalAbierto(false)}
        className="modal-react"
        overlayClassName="modal-overlay"
        style={{ content: { maxWidth: 500 } }}
      >
        <div className="modal-header">
          <h5 className="modal-title">{editando ? "Editar ejercicio" : "Nuevo ejercicio"}</h5>
          <button className="close" onClick={() => setModalAbierto(false)}><span>&times;</span></button>
        </div>
        <div className="modal-body mt-2">
          <div className="mb-3">
            <label className="form-label">Categoría</label>
            {categoriaModo === "existente" ? (
              <div className="input-group">
                <select
                  className="form-select"
                  value={form.id_categoria}
                  onChange={(e) => handleCategoriaSelect(e.target.value)}
                >
                  <option value="">Seleccioná una categoría</option>
                  {categorias.map((c) => (
                    <option key={c.id_categoria} value={c.id_categoria}>{c.nombre_categoria}</option>
                  ))}
                  <option value={NUEVA_CATEGORIA}>+ Agregar nueva categoría</option>
                </select>
                {form.id_categoria && (
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    title="Eliminar esta categoría"
                    disabled={eliminandoCategoria}
                    onClick={handleEliminarCategoria}
                  >
                    <i className="ri-delete-bin-line"></i>
                  </button>
                )}
              </div>
            ) : (
              <div className="input-group">
                <input
                  className="form-control"
                  placeholder="Nombre de la nueva categoría"
                  value={nuevaCategoriaNombre}
                  onChange={(e) => setNuevaCategoriaNombre(e.target.value)}
                  autoFocus
                />
                {categorias.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => { setCategoriaModo("existente"); setNuevaCategoriaNombre(""); }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="mb-3">
            <label className="form-label">Nombre del ejercicio</label>
            <input
              className="form-control"
              disabled={!categoriaElegida}
              placeholder={categoriaElegida ? "" : "Primero elegí o creá una categoría"}
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary me-2" onClick={() => setModalAbierto(false)}>Cancelar</button>
          <button className="btn btn-admin" onClick={handleGuardar} disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </Modal>
    </>
  );
}
