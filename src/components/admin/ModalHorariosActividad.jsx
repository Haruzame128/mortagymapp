import { useState, useEffect } from "react";
import Modal from "react-modal";
import Swal from "sweetalert2";
import { horariosApi, profesoresApi } from "../../services/api";

Modal.setAppElement("#root");

const FORM_HORARIO_VACIO = { dia: "", hora: "", cupo_maximo: 20, id_profesor: "" };
const DIAS_SEMANA = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado"];
// El backend guarda los días sin tilde; así se muestran.
const NOMBRE_DIA = { Miercoles: "Miércoles", Sabado: "Sábado" };
const nombreDia = (d) => NOMBRE_DIA[d] || d;

// Horarios de una actividad, con una pestaña por día.
// `actividad` es una fila de actividadesApi.getByDisciplina (una por
// actividad + profesor): se muestran los horarios de ese profesor, o los
// "sin asignar" si la fila no tiene profesor.
// - Normal (Administrador): editar (día, hora, profesor, cupo), agregar,
//   eliminar y asignar co-profesores.
// - `soloLectura` (Editor): solo se ven hora, profesor y cupo.
export default function ModalHorariosActividad({ isOpen, onClose, actividad, puedeAgregar = true, soloLectura = false }) {
  const [horarios, setHorarios] = useState([]);            // como están guardados
  const [horariosEditados, setHorariosEditados] = useState([]); // copia que se modifica en modo edición
  const [editando, setEditando] = useState(false);
  const [vista, setVista] = useState("lista"); // "lista" | "nuevo"
  const [formNuevo, setFormNuevo] = useState(FORM_HORARIO_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [profesores, setProfesores] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [diaActivo, setDiaActivo] = useState(null); // pestaña elegida (null = la primera)

  const recargarHorarios = async () => {
    const todos = await horariosApi.getAll();
    const filtrados = todos.filter((h) =>
      Number(h.id_actividad) === Number(actividad.id_actividad) &&
      (actividad.id_profesor ? Number(h.id_profesor) === Number(actividad.id_profesor) : !h.id_profesor)
    );
    setHorarios(filtrados);
    setHorariosEditados(filtrados);
  };

  // Al abrir: estado limpio y carga de horarios + profesores (por separado,
  // para que si falla uno el otro se muestre igual).
  useEffect(() => {
    if (!isOpen || !actividad) return;
    setEditando(false);
    setDiaActivo(null);
    setVista("lista");
    setFormNuevo({ ...FORM_HORARIO_VACIO, id_profesor: actividad.id_profesor || "" });
    setCargando(true);
    recargarHorarios()
      .catch((err) => Swal.fire("Error", err.message || "No se pudieron cargar los horarios", "error"))
      .finally(() => setCargando(false));
    // En solo lectura el nombre del profesor ya viene en cada horario.
    if (soloLectura) return;
    profesoresApi.getOpciones()
      .then(setProfesores)
      .catch((err) => {
        setProfesores([]);
        Swal.fire("Aviso", `No se pudo cargar la lista de profesores: ${err.message}`, "warning");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, actividad]);

  const editarCampo = (idHorario, campo, valor) =>
    setHorariosEditados((prev) => prev.map((h) => (h.id_horario === idHorario ? { ...h, [campo]: valor } : h)));

  const handleGuardarCambios = async () => {
    try {
      await Promise.all(
        horariosEditados.map((h) =>
          horariosApi.update(h.id_horario, {
            dia: h.dia_h,
            hora: h.hora_h?.slice(0, 5),
            cupo_maximo: Number(h.cupo_maximo),
            cupo_actual: Number(h.cupo_actual),
            id_profesor: h.id_profesor ? Number(h.id_profesor) : null,
          })
        )
      );
      Swal.fire("¡Listo!", "Horarios actualizados", "success");
      setEditando(false);
      await recargarHorarios();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    }
  };

  const handleEliminar = (h) => {
    Swal.fire({
      title: "¿Eliminar horario?",
      text: `${nombreDia(h.dia_h)} ${h.hora_h?.slice(0, 5)} — esta acción no se puede deshacer`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        await horariosApi.remove(h.id_horario);
        await recargarHorarios();
      } catch (err) {
        Swal.fire("Error", err.message, "error");
      }
    });
  };

  // Co-profesores: otros profesores que dan la misma clase (ej. Natación).
  const handleCoprofesores = async (h) => {
    let actuales = [];
    try {
      actuales = await horariosApi.getCoprofesores(h.id_horario);
    } catch (err) {
      Swal.fire("Error", err.message, "error");
      return;
    }
    const idsActuales = new Set(actuales.map((p) => String(p.id_profesor)));
    const opciones = profesores.filter((p) => Number(p.id_profesor) !== Number(h.id_profesor));

    const { value: seleccionados } = await Swal.fire({
      title: "Co-profesores",
      html: `
        <div class="text-start">
          <p class="mb-2 small text-muted">
            ${nombreDia(h.dia_h)} ${h.hora_h?.slice(0, 5)} — titular: ${h.profesor_nombre || "sin asignar"}.
            Marcá quién más da esta misma clase. Cada uno cobra su sueldo completo, de forma independiente.
          </p>
          ${opciones.map((p) => `
            <div class="form-check">
              <input class="form-check-input" type="checkbox" value="${p.id_profesor}" id="swal-coprof-${p.id_profesor}" ${idsActuales.has(String(p.id_profesor)) ? "checked" : ""} />
              <label class="form-check-label" for="swal-coprof-${p.id_profesor}">${p.nomap_p}</label>
            </div>
          `).join("") || '<p class="text-muted">No hay otros profesores para asignar.</p>'}
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Guardar",
      cancelButtonText: "Cancelar",
      preConfirm: () => opciones
        .map((p) => p.id_profesor)
        .filter((id) => document.getElementById(`swal-coprof-${id}`)?.checked),
    });
    if (!seleccionados) return;

    try {
      await horariosApi.setCoprofesores(h.id_horario, seleccionados);
      Swal.fire("¡Listo!", "Co-profesores actualizados", "success");
      await recargarHorarios();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    }
  };

  const handleAgregar = async () => {
    if (!formNuevo.dia || !formNuevo.hora) {
      Swal.fire("Error", "Día y hora son obligatorios", "warning");
      return;
    }
    const idProfesor = formNuevo.id_profesor ? Number(formNuevo.id_profesor) : null;
    const duplicado = horarios.some((h) =>
      h.dia_h === formNuevo.dia &&
      h.hora_h?.slice(0, 5) === formNuevo.hora &&
      Number(h.id_profesor || 0) === Number(idProfesor || 0)
    );
    if (duplicado) {
      Swal.fire("Horario duplicado", "Ya existe un horario de esta actividad en ese día y hora", "warning");
      return;
    }

    setGuardando(true);
    try {
      await horariosApi.create({
        id_actividad: actividad.id_actividad,
        id_profesor: idProfesor,
        dia: formNuevo.dia,
        hora: formNuevo.hora,
        cupo_maximo: Number(formNuevo.cupo_maximo),
      });
      setDiaActivo(formNuevo.dia); // al volver, mostrar el día del horario recién creado
      setFormNuevo({ ...FORM_HORARIO_VACIO, id_profesor: actividad.id_profesor || "" });
      setVista("lista");
      await recargarHorarios();
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  // Pestañas: se arman con el día GUARDADO de cada horario. Así, si en modo
  // edición se le cambia el día a un horario, sigue en su pestaña hasta guardar.
  const diaGuardado = Object.fromEntries(horarios.map((h) => [h.id_horario, h.dia_h]));
  const horariosPorDia = DIAS_SEMANA
    .map((dia) => ({
      dia,
      lista: horariosEditados
        .filter((h) => diaGuardado[h.id_horario] === dia)
        .sort((a, b) => {
          const ha = horarios.find((x) => x.id_horario === a.id_horario)?.hora_h || "";
          const hb = horarios.find((x) => x.id_horario === b.id_horario)?.hora_h || "";
          return ha.localeCompare(hb);
        }),
    }))
    .filter((g) => g.lista.length > 0);
  const grupoActivo = horariosPorDia.find((g) => g.dia === diaActivo) || horariosPorDia[0];

  const pestanas = (
    <ul className="nav nav-tabs nav-tabs-scroll mb-3 flex-nowrap">
      {horariosPorDia.map(({ dia }) => (
        <li className="nav-item" key={dia}>
          <button
            type="button"
            className={`nav-link text-nowrap ${grupoActivo?.dia === dia ? "active fw-semibold" : ""}`}
            onClick={() => setDiaActivo(dia)}
          >
            {nombreDia(dia)}
          </button>
        </li>
      ))}
    </ul>
  );

  const nombreProfesor = (h) => (
    <>
      {h.profesor_nombre || <span className="text-muted">Sin asignar</span>}
      {h.coprofesores_nombres && (
        <small className="text-muted d-block">+ {h.coprofesores_nombres}</small>
      )}
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onClose}
      className="modal-react"
      overlayClassName="modal-overlay"
      style={{ content: { maxWidth: 820, width: "95%" } }}
    >
      <div className="modal-header pb-2">
        <h5 className="modal-title">
          Horarios – {actividad?.nombre_a}
          {actividad?.profesor ? ` (${actividad.profesor})` : ""}
        </h5>
        <button className="close" onClick={onClose}><span>&times;</span></button>
      </div>

      <div className="modal-body mt-2 mb-3">
        {vista === "lista" ? (
          cargando ? (
            <div className="text-center py-3">
              <div className="spinner-border text-secondary" role="status" />
            </div>
          ) : horariosPorDia.length === 0 ? (
            <p className="text-muted text-center">No hay horarios cargados</p>
          ) : (
            <>
              {pestanas}

              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      {editando && <th style={{ width: 150 }}>Día</th>}
                      <th style={{ width: 120 }}>Hora</th>
                      <th>Profesor</th>
                      <th className="text-center" style={{ width: 110 }}>Cupo máx.</th>
                      {!soloLectura && <th className="text-center" style={{ width: 100 }}>Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {grupoActivo.lista.map((h) => (
                      <tr key={h.id_horario}>
                        {/* DÍA: solo al editar, para poder mover el horario a otro día */}
                        {editando && (
                          <td>
                            <select className="form-select form-select-sm" value={h.dia_h}
                              onChange={(e) => editarCampo(h.id_horario, "dia_h", e.target.value)}>
                              {DIAS_SEMANA.map((d) => <option key={d} value={d}>{nombreDia(d)}</option>)}
                            </select>
                          </td>
                        )}
                        {/* HORA */}
                        <td>
                          {editando ? (
                            <input type="time" className="form-control form-control-sm"
                              value={h.hora_h?.slice(0, 5) || ""}
                              onChange={(e) => editarCampo(h.id_horario, "hora_h", e.target.value)} />
                          ) : (
                            <span className="fw-semibold">{h.hora_h?.slice(0, 5)}</span>
                          )}
                        </td>
                        {/* PROFESOR */}
                        <td>
                          {editando ? (
                            <>
                              <select className="form-select form-select-sm" value={h.id_profesor || ""}
                                onChange={(e) => editarCampo(h.id_horario, "id_profesor", e.target.value || null)}>
                                <option value="">Sin asignar</option>
                                {profesores.map((p) => (
                                  <option key={p.id_profesor} value={p.id_profesor}>{p.nomap_p}</option>
                                ))}
                              </select>
                              {h.coprofesores_nombres && (
                                <small className="text-muted d-block">+ {h.coprofesores_nombres}</small>
                              )}
                            </>
                          ) : (
                            nombreProfesor(h)
                          )}
                        </td>
                        {/* CUPO MÁXIMO */}
                        <td className="text-center">
                          {editando ? (
                            <input type="number" className="form-control form-control-sm text-center" min="1"
                              value={h.cupo_maximo}
                              onChange={(e) => editarCampo(h.id_horario, "cupo_maximo", e.target.value)} />
                          ) : (
                            h.cupo_maximo
                          )}
                        </td>
                        {/* CO-PROFESORES + ELIMINAR */}
                        {!soloLectura && (
                          <td className="text-center">
                            <div className="btn-group btn-group-sm">
                              <button className="btn btn-outline-secondary"
                                title="Co-profesores (dan la misma clase juntos)"
                                onClick={() => handleCoprofesores(h)}>
                                <i className="ri-team-line"></i>
                              </button>
                              <button className="btn btn-outline-danger"
                                title="Eliminar horario"
                                onClick={() => handleEliminar(h)}>
                                <i className="ri-delete-bin-line"></i>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {editando && (
                <small className="text-muted d-block mt-2">
                  Los cambios se aplican a todos los días al tocar "Guardar cambios". Si le cambiás el
                  día a un horario, va a pasar a la pestaña del día nuevo después de guardar.
                </small>
              )}
            </>
          )
        ) : (
          /* FORMULARIO NUEVO HORARIO */
          <div className="row g-3">
            <div className="col-12 col-md">
              <label className="form-label small mb-1">Día</label>
              <select className="form-select" value={formNuevo.dia}
                onChange={(e) => setFormNuevo({ ...formNuevo, dia: e.target.value })}>
                <option value="">Seleccionar</option>
                {DIAS_SEMANA.map((d) => <option key={d} value={d}>{nombreDia(d)}</option>)}
              </select>
            </div>
            <div className="col-12 col-md">
              <label className="form-label small mb-1">Hora</label>
              <input type="time" className="form-control" value={formNuevo.hora}
                onChange={(e) => setFormNuevo({ ...formNuevo, hora: e.target.value })} />
            </div>
            <div className="col-12 col-md">
              <label className="form-label small mb-1">Cupo máximo</label>
              <input type="number" className="form-control" min="1" value={formNuevo.cupo_maximo}
                onChange={(e) => setFormNuevo({ ...formNuevo, cupo_maximo: e.target.value })} />
            </div>
            <div className="col-12 mb-3">
              <label className="form-label small mb-1">Profesor</label>
              <select className="form-select" value={formNuevo.id_profesor}
                onChange={(e) => setFormNuevo({ ...formNuevo, id_profesor: e.target.value })}>
                <option value="">Sin asignar</option>
                {profesores.map((p) => (
                  <option key={p.id_profesor} value={p.id_profesor}>{p.nomap_p}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="modal-footer">
        {soloLectura ? (
          <button className="btn btn-secondary" onClick={onClose}>Cerrar</button>
        ) : vista === "lista" ? (
          <>
            {!editando && puedeAgregar && (
              <button className="btn btn-admin me-auto"
                onClick={() => {
                  // Proponer el día de la pestaña que se está mirando.
                  setFormNuevo((f) => ({ ...f, dia: f.dia || grupoActivo?.dia || "" }));
                  setVista("nuevo");
                }}>
                <i className="ri-add-line"></i> Agregar horario
              </button>
            )}
            {editando && (
              <button className="btn btn-secondary me-auto"
                onClick={() => { setEditando(false); setHorariosEditados(horarios); }}>
                <i className="ri-close-line"></i> Cancelar edición
              </button>
            )}
            {!editando && (
              <button className="btn btn-secondary me-2" onClick={onClose}>Cerrar</button>
            )}
            {horarios.length > 0 && (
              <button className="btn btn-admin"
                onClick={() => (editando ? handleGuardarCambios() : setEditando(true))}>
                {editando ? "Guardar cambios" : "Editar"}
              </button>
            )}
          </>
        ) : (
          <>
            <button className="btn btn-secondary me-auto" onClick={() => setVista("lista")}>
              <i className="ri-arrow-left-line"></i> Volver
            </button>
            <button className="btn btn-admin" onClick={handleAgregar} disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar horario"}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
