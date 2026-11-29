import { useState, useEffect } from "react";
import Modal from "react-modal";
import Swal from "sweetalert2";
import { profesoresApi, disciplinasApi } from "../../services/api";

Modal.setAppElement("#root");

const MODALIDADES = [
  { value: "porcentaje", label: "Porcentaje del recaudado" },
  { value: "por_hora", label: "Por hora" },
  { value: "monto_fijo", label: "Monto fijo por alumno" },
];

const CONDICION_VACIA = { id_disciplina: "", modalidad: "porcentaje", valor: "" };
const hoy = () => new Date().toISOString().slice(0, 10);

// Alta / renovación de contrato de un profesor. Si ya tiene uno vigente, el
// backend lo cierra (rescindido, motivo "Renovación") y crea el nuevo.
export default function ModalContratoProfesor({ isOpen, onClose, profesorId, nombreProfesor, esRenovacion, onGuardado }) {
  const [disciplinas, setDisciplinas] = useState([]);
  const [fechaAlta, setFechaAlta] = useState(hoy());
  const [duracionMeses, setDuracionMeses] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [condiciones, setCondiciones] = useState([{ ...CONDICION_VACIA }]);
  const [guardando, setGuardando] = useState(false);

  // Cada vez que se abre, el formulario arranca limpio.
  useEffect(() => {
    if (!isOpen) return;
    setFechaAlta(hoy());
    setDuracionMeses("");
    setObservaciones("");
    setCondiciones([{ ...CONDICION_VACIA }]);
    if (disciplinas.length === 0) disciplinasApi.getAll().then(setDisciplinas).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const cambiarCondicion = (idx, campo, valor) =>
    setCondiciones((prev) => prev.map((c, i) => (i === idx ? { ...c, [campo]: valor } : c)));

  const handleGuardar = async () => {
    const validas = condiciones
      .filter((c) => c.id_disciplina && c.modalidad && c.valor !== "")
      .map((c) => ({ id_disciplina: Number(c.id_disciplina), modalidad: c.modalidad, valor: Number(c.valor) }));

    if (validas.length === 0) {
      Swal.fire("Error", "Agregá al menos una condición (disciplina, modalidad y valor)", "warning");
      return;
    }

    if (esRenovacion) {
      const { isConfirmed } = await Swal.fire({
        title: "¿Renovar el contrato?",
        text: "El contrato vigente se va a cerrar y se crea este nuevo en su lugar.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, renovar",
        cancelButtonText: "Cancelar",
      });
      if (!isConfirmed) return;
    }

    setGuardando(true);
    try {
      await profesoresApi.crearContrato(profesorId, {
        fecha_alta: fechaAlta,
        duracion_meses: duracionMeses ? Number(duracionMeses) : null,
        observaciones: observaciones.trim() || null,
        condiciones: validas,
      });
      Swal.fire("¡Listo!", esRenovacion ? "Contrato renovado correctamente" : "Contrato registrado correctamente", "success");
      onClose();
      onGuardado?.();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo registrar el contrato", "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onClose}
      className="modal-react"
      overlayClassName="modal-overlay"
      style={{ content: { maxWidth: 720 } }}
    >
      <div className="modal-header">
        <h5 className="modal-title">
          {esRenovacion ? "Renovar contrato" : "Nuevo contrato"}
          {nombreProfesor ? ` — ${nombreProfesor}` : ""}
        </h5>
        <button className="close" onClick={onClose}><span>&times;</span></button>
      </div>

      <div className="modal-body mt-2">
        <div className="row g-2 mb-2">
          <div className="col-md-6">
            <label className="form-label small">Fecha de alta</label>
            <input type="date" className="form-control" value={fechaAlta}
              onChange={(e) => setFechaAlta(e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Duración (meses)</label>
            <input type="number" min="1" className="form-control" placeholder="Vacío = sin plazo"
              value={duracionMeses} onChange={(e) => setDuracionMeses(e.target.value)} />
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label small">Observaciones</label>
          <input type="text" className="form-control" value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)} />
        </div>

        <label className="form-label fw-semibold">Condiciones</label>
        {condiciones.map((c, idx) => (
          <div className="row g-2 align-items-end mb-2" key={idx}>
            <div className="col-md-5">
              <label className="form-label small">Disciplina</label>
              <select className="form-select" value={c.id_disciplina}
                onChange={(e) => cambiarCondicion(idx, "id_disciplina", e.target.value)}>
                <option value="">Seleccionar</option>
                {disciplinas.filter((d) => d.activo_d).map((d) => (
                  <option key={d.id_disciplina} value={d.id_disciplina}>{d.nombre_d}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small">Modalidad</label>
              <select className="form-select" value={c.modalidad}
                onChange={(e) => cambiarCondicion(idx, "modalidad", e.target.value)}>
                {MODALIDADES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small">Valor</label>
              <input type="number" min="0" className="form-control" value={c.valor}
                onChange={(e) => cambiarCondicion(idx, "valor", e.target.value)} />
            </div>
            <div className="col-md-1">
              {condiciones.length > 1 && (
                <button type="button" className="btn btn-sm btn-outline-danger w-100" title="Quitar"
                  onClick={() => setCondiciones((prev) => prev.filter((_, i) => i !== idx))}>
                  <i className="ri-close-line"></i>
                </button>
              )}
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-sm btn-outline-secondary"
          onClick={() => setCondiciones((prev) => [...prev, { ...CONDICION_VACIA }])}>
          <i className="ri-add-line"></i> Agregar disciplina
        </button>
      </div>

      <div className="modal-footer">
        <button className="btn btn-secondary me-2" onClick={onClose}>Cancelar</button>
        <button className="btn btn-admin" onClick={handleGuardar} disabled={guardando}>
          {guardando ? "Guardando..." : esRenovacion ? "Renovar contrato" : "Guardar contrato"}
        </button>
      </div>
    </Modal>
  );
}
