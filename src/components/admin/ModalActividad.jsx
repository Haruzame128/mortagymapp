import { useState, useEffect } from "react";
import Modal from "react-modal";
import Swal from "sweetalert2";
import { actividadesApi } from "../../services/api";

Modal.setAppElement("#root");

const FORM_VACIO = { nombre: "", descripcion: "", max_inasistencia: 3 };

// Alta / edición de una actividad. Sin `actividad` crea una nueva en
// `idDisciplina`; con `actividad` edita sus datos.
export default function ModalActividad({ isOpen, onClose, actividad, idDisciplina, onGuardado }) {
  const esNueva = !actividad;
  const [form, setForm] = useState(FORM_VACIO);
  const [original, setOriginal] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (actividad) {
      const datos = {
        nombre: actividad.nombre_a || "",
        descripcion: actividad.descripcion_a || "",
        max_inasistencia: actividad.max_inasistencia ?? 3,
      };
      setForm(datos);
      setOriginal(datos);
    } else {
      setForm(FORM_VACIO);
      setOriginal(null);
    }
  }, [isOpen, actividad]);

  const nombreCorto = form.nombre.trim().length > 0 && form.nombre.trim().length < 3;
  const sinCambios = !esNueva && original &&
    form.nombre.trim() === original.nombre.trim() &&
    form.descripcion.trim() === original.descripcion.trim() &&
    Number(form.max_inasistencia) === Number(original.max_inasistencia);

  const handleGuardar = async () => {
    const nombre = form.nombre.trim();
    if (nombre.length < 3) {
      Swal.fire("Error", "El nombre debe tener al menos 3 caracteres", "warning");
      return;
    }
    if (isNaN(form.max_inasistencia) || Number(form.max_inasistencia) < 0) {
      Swal.fire("Error", "El máximo de inasistencias debe ser un número válido", "warning");
      return;
    }

    const datos = {
      nombre,
      descripcion: form.descripcion.trim(),
      max_inasistencia: Number(form.max_inasistencia),
    };

    setGuardando(true);
    try {
      if (esNueva) {
        await actividadesApi.create({ id_disciplina: idDisciplina, ...datos });
        Swal.fire("¡Listo!", "Actividad creada correctamente", "success");
      } else {
        await actividadesApi.update(actividad.id_actividad, datos);
        Swal.fire("¡Listo!", "Actividad actualizada correctamente", "success");
      }
      onClose();
      onGuardado?.();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onRequestClose={onClose} className="modal-react" overlayClassName="modal-overlay">
      <div className="modal-header">
        <h5 className="modal-title">{esNueva ? "Nueva actividad" : "Editar actividad"}</h5>
        <button className="close" onClick={onClose}><span>&times;</span></button>
      </div>
      <div className="modal-body mt-2">
        <div className="mb-3">
          <label className="form-label">Nombre <span className="text-danger">*</span></label>
          <input
            className={`form-control ${nombreCorto ? "is-invalid" : ""}`}
            value={form.nombre}
            maxLength={100}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          />
          {nombreCorto && <div className="invalid-feedback">Mínimo 3 caracteres</div>}
        </div>
        <div className="mb-3">
          <label className="form-label">Descripción</label>
          <textarea
            className="form-control"
            rows="2"
            maxLength={300}
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
          />
          <div className="form-text text-end">{form.descripcion.length}/300</div>
        </div>
        <div className="mb-3">
          <label className="form-label">Máximo de inasistencias <span className="text-danger">*</span></label>
          <input
            type="number"
            className="form-control"
            min="0"
            max="99"
            value={form.max_inasistencia}
            onChange={(e) => setForm({ ...form, max_inasistencia: parseInt(e.target.value) || 0 })}
          />
          <div className="form-text">Cantidad de faltas permitidas antes de dar de baja al alumno</div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary me-2" onClick={onClose}>Cancelar</button>
        <button
          className="btn btn-admin"
          onClick={handleGuardar}
          disabled={guardando || form.nombre.trim().length < 3 || sinCambios}
        >
          {guardando ? "Guardando..." : esNueva ? "Crear actividad" : "Guardar cambios"}
        </button>
      </div>
    </Modal>
  );
}
