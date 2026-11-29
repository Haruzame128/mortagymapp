import { useState, useEffect } from "react";
import Modal from "react-modal";
import Swal from "sweetalert2";

Modal.setAppElement("#root");

export default function ModalPagarSueldo({ isOpen, onClose, profesor, onSubmit }) {
  const [formData, setFormData] = useState({
    medio_pago: "Efectivo",
    numero_comprobante: "",
    observaciones: "",
  });

  useEffect(() => {
    if (profesor) {
      setFormData({
        medio_pago: "Efectivo",
        numero_comprobante: "",
        observaciones: "",
      });
    }
  }, [profesor, isOpen]);

  // Los valores deben coincidir exactamente con el check constraint de
  // movimientos.medio_pago_m (sin tildes) — con tilde el pago se guarda en
  // sueldos_pagados pero el egreso en movimientos revienta y hace rollback
  // de todo el pago.
  const mediosPago = [
    { value: "Efectivo", label: "Efectivo" },
    { value: "Debito", label: "Débito" },
    { value: "Transferencia", label: "Transferencia" },
    { value: "Credito", label: "Crédito" },
  ];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.medio_pago) {
      Swal.fire("Error", "Debes seleccionar un medio de pago", "error");
      return;
    }

    onSubmit({
      profesor_id: profesor.profesor_id,
      profesor_nombre: profesor.profesor_nombre,
      monto: profesor.monto,
      medio_pago: formData.medio_pago,
      numero_comprobante: formData.numero_comprobante,
      observaciones: formData.observaciones,
      fecha: new Date().toISOString().slice(0, 10),
      detalle: profesor.condiciones,
    });
  };

  if (!profesor) return null;

  const formatoCondicion = (c) =>
    c.modalidad === "porcentaje" ? `${Number(c.valor)}%`
      : c.modalidad === "por_hora" ? `$${Number(c.valor).toLocaleString("es-AR")}/hora`
      : `$${Number(c.valor).toLocaleString("es-AR")}/alumno`;

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onClose}
      contentLabel="Pagar sueldo"
      className="modal-react"
      overlayClassName="modal-overlay"
      style={{ content: { maxWidth: 560, width: "95%" } }}
    >
      {/* El form envuelve cuerpo y pie para que "Confirmar pago" lo envíe */}
      <form onSubmit={handleSubmit}>
        <div className="modal-header">
          <h5 className="modal-title">Pagar sueldo — {profesor.profesor_nombre}</h5>
          <button type="button" className="close" onClick={onClose}>
            <span>&times;</span>
          </button>
        </div>

        <div className="modal-body pt-3">
          <div className="bg-light rounded p-3 mb-4">
            <div className="row g-3">
              <div className="col-7">
                <small className="text-muted d-block mb-1">Condiciones</small>
                {profesor.condiciones?.length ? (
                  profesor.condiciones.map((c) => (
                    <div key={c.disciplina}>
                      {c.disciplina}: <span className="fw-semibold">{formatoCondicion(c)}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-muted">—</span>
                )}
              </div>
              <div className="col-5">
                <small className="text-muted d-block mb-1">Clientes que pagaron</small>
                <span className="fw-semibold">{profesor.clientes_pagos}</span>
              </div>
            </div>

            <div className="d-flex justify-content-between align-items-center border-top mt-3 pt-3">
              <span className="text-muted">Monto total a pagar</span>
              <span className="fs-4 fw-semibold text-success">
                ${parseFloat(profesor.monto).toLocaleString("es-AR", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* DATOS DEL PAGO */}
          <div className="row g-3">
            <div className="col-sm-6">
              <label className="form-label">Medio de pago <span className="text-danger">*</span></label>
              <select
                className="form-select"
                name="medio_pago"
                value={formData.medio_pago}
                onChange={handleChange}
                required
              >
                <option value="">Seleccionar</option>
                {mediosPago.map((medio) => (
                  <option key={medio.value} value={medio.value}>
                    {medio.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-sm-6">
              <label className="form-label">Número de comprobante</label>
              <input
                type="text"
                className="form-control"
                name="numero_comprobante"
                value={formData.numero_comprobante}
                onChange={handleChange}
                placeholder="Ej: TRF-001, CHQ-123"
              />
            </div>

            <div className="col-12">
              <label className="form-label">Observaciones</label>
              <textarea
                className="form-control"
                name="observaciones"
                value={formData.observaciones}
                onChange={handleChange}
                rows="2"
                placeholder="Notas adicionales sobre el pago"
              />
            </div>
          </div>
        </div>

        <div className="modal-footer d-flex justify-content-end gap-2 mt-3">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-success">
            <i className="ri-check-line"></i> Confirmar pago
          </button>
        </div>
      </form>
    </Modal>
  );
}
