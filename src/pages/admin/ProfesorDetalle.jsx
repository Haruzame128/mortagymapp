import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { profesoresApi, contratosApi, sueldosApi, horariosApi } from "../../services/api";
import { abrirDialogoAptoMedico, badgeAptoMedico } from "../../utils/aptoMedico";
import ModalContratoProfesor from "../../components/admin/ModalContratoProfesor";
import "../../styles/Admin.css";

const formatoModalidad = (c) => {
  if (c.modalidad === "porcentaje") return `${c.valor}%`;
  if (c.modalidad === "por_hora") return `$${c.valor}/hora`;
  return `$${c.valor}/alumno`;
};

// Orden de los días tal como los guarda el backend (sin tilde) y cómo se muestran.
const DIAS_SEMANA = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];
const NOMBRE_DIA = { Miercoles: "Miércoles", Sabado: "Sábado" };

const estadoBadgeContrato = (estado) => {
  if (estado === "vigente") return <span className="badge bg-success">Vigente</span>;
  if (estado === "vencido") return <span className="badge bg-danger">Vencido</span>;
  if (estado === "rescindido") return <span className="badge bg-secondary">Rescindido</span>;
  return <span className="badge bg-secondary">—</span>;
};

export default function ProfesorDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [profesor, setProfesor] = useState(null);
  const [contratos, setContratos] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [horariosAQuitar, setHorariosAQuitar] = useState([]);
  const [diasAbiertos, setDiasAbiertos] = useState([]);
  const [diaAlumnos, setDiaAlumnos] = useState(null); // pestaña de día elegida (null = el primero)
  const [clasesAbiertas, setClasesAbiertas] = useState([]); // id_horario de las clases desplegadas
  const [alumnos, setAlumnos] = useState([]);
  const [modalContrato, setModalContrato] = useState(false);
  const [cargando, setCargando] = useState(true);

  const cargarTodo = async () => {
    try {
      setCargando(true);
      const [datosProfesor, historialContratos, historialPagos, todosLosHorarios, alumnosHorarios] = await Promise.all([
        profesoresApi.getById(id),
        profesoresApi.getContratos(id),
        sueldosApi.getHistorial(),
        horariosApi.getAll(),
        profesoresApi.getAlumnos(id),
      ]);
      setProfesor(datosProfesor);
      setContratos(historialContratos);
      setPagos(historialPagos.filter((p) => Number(p.id_profesor) === Number(id)));
      setHorarios(todosLosHorarios.filter((h) => Number(h.id_profesor) === Number(id)));
      setAlumnos(alumnosHorarios || []);
      setHorariosAQuitar([]);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar el profesor", "error");
      navigate("/admin/profesores");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarTodo(); }, [id]);

  const toggleHorarioAQuitar = (id) =>
    setHorariosAQuitar((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const toggleDiaAbierto = (dia) =>
    setDiasAbiertos((prev) => (prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]));

  const toggleClaseAbierta = (idHorario) =>
    setClasesAbiertas((prev) =>
      prev.includes(idHorario) ? prev.filter((x) => x !== idHorario) : [...prev, idHorario],
    );

  // Tilda o destilda todos los horarios de un día, sin tocar los de otros días.
  const toggleDiaAQuitar = (lista, marcar) => {
    const ids = lista.map((h) => h.id_horario);
    setHorariosAQuitar((prev) =>
      marcar ? [...new Set([...prev, ...ids])] : prev.filter((x) => !ids.includes(x)),
    );
  };

  const quitarHorariosDelProfesor = (lista) =>
    Promise.all(
      lista.map((h) =>
        horariosApi.update(h.id_horario, {
          dia: h.dia_h,
          hora: h.hora_h?.slice(0, 5),
          cupo_maximo: Number(h.cupo_maximo),
          cupo_actual: Number(h.cupo_actual),
          id_profesor: null,
        }),
      ),
    );

  const handleQuitarHorario = (h) => {
    Swal.fire({
      title: "¿Quitar este horario del profesor?",
      text: `${h.nombre_d} - ${h.nombre_a} (${h.dia_h} ${h.hora_h?.slice(0, 5)})`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        await quitarHorariosDelProfesor([h]);
        cargarTodo();
      } catch (error) {
        Swal.fire("Error", error.message || "No se pudo quitar el horario", "error");
      }
    });
  };

  const handleQuitarHorariosSeleccionados = () => {
    if (horariosAQuitar.length === 0) return;
    Swal.fire({
      title: `¿Quitar ${horariosAQuitar.length} horario(s) del profesor?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "Cancelar",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      try {
        const seleccionados = horarios.filter((h) => horariosAQuitar.includes(h.id_horario));
        await quitarHorariosDelProfesor(seleccionados);
        cargarTodo();
      } catch (error) {
        Swal.fire("Error", error.message || "No se pudieron quitar los horarios", "error");
      }
    });
  };

  const handleRescindirContrato = async () => {
    const { value: motivo } = await Swal.fire({
      title: "Rescindir contrato",
      input: "textarea",
      inputLabel: "Motivo de la baja",
      inputPlaceholder: "Ej: renuncia, cierre de disciplina, etc.",
      showCancelButton: true,
      confirmButtonText: "Rescindir",
      confirmButtonColor: "#dc3545",
      cancelButtonText: "Cancelar",
      inputValidator: (value) => !value && "El motivo es obligatorio",
    });
    if (!motivo) return;

    try {
      await contratosApi.rescindir(profesor.contrato_vigente.id_contrato, { motivo });
      Swal.fire("Listo", "Contrato rescindido. El profesor quedó inactivo.", "success");
      cargarTodo();
    } catch (error) {
      const horariosPendientes = error.data?.horarios;
      if (horariosPendientes?.length) {
        const lista = horariosPendientes
          .map((h) => `• ${h.nombre_d} / ${h.nombre_a} — ${h.dia_h} ${h.hora_h?.slice(0, 5)}`)
          .join("<br>");
        Swal.fire({
          title: "No se puede dar de baja",
          html: `Todavía tiene horarios asignados:<br><br>${lista}<br><br>Quitalos desde "Horarios asignados" más abajo y volvé a intentar.`,
          icon: "warning",
        });
      } else {
        Swal.fire("Error", error.message || "No se pudo rescindir el contrato", "error");
      }
    }
  };

  if (cargando) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-secondary" role="status" />
      </div>
    );
  }

  if (!profesor) return null;

  const contratoVigente = profesor.contrato_vigente;

  // Solo se muestran los 3 registros más recientes de cada historial.
  const ultimosContratos = [...contratos]
    .sort((a, b) => new Date(b.fecha_alta) - new Date(a.fecha_alta) || b.id_contrato - a.id_contrato)
    .slice(0, 3);
  const ultimosPagos = [...pagos]
    .sort((a, b) => new Date(b.fecha_pago) - new Date(a.fecha_pago) || b.id_sueldo - a.id_sueldo)
    .slice(0, 3);

  // Horarios agrupados por día (lunes a domingo), cada grupo ordenado por hora.
  // Solo aparecen los días que tienen al menos un horario.
  const horariosPorDia = DIAS_SEMANA
    .map((dia) => ({
      dia,
      lista: horarios
        .filter((h) => h.dia_h === dia)
        .sort((a, b) => (a.hora_h || "").localeCompare(b.hora_h || "")),
    }))
    .filter((g) => g.lista.length > 0);

  // Alumnos agrupados por día y, dentro de cada día, por clase (horario),
  // ordenadas por hora y con los alumnos en orden alfabético.
  // Se parte de los horarios del profesor para que aparezcan todos sus días y
  // clases, aunque todavía no tengan alumnos (se muestran con 0).
  const alumnosPorDia = DIAS_SEMANA
    .map((dia) => {
      const delDia = alumnos.filter((al) => al.dia_h === dia);
      const clases = horarios
        .filter((h) => h.dia_h === dia)
        .map((h) => ({ id_horario: h.id_horario, hora_h: h.hora_h, nombre_d: h.nombre_d, nombre_a: h.nombre_a, alumnos: [] }));
      delDia.forEach((al) => {
        // Si el alumno está en un horario que no figura en la lista (ej. compartido
        // con otro profesor), se agrega esa clase igual para no perderlo.
        let clase = clases.find((c) => Number(c.id_horario) === Number(al.id_horario));
        if (!clase) {
          clase = { id_horario: al.id_horario, hora_h: al.hora_h, nombre_d: al.nombre_d, nombre_a: al.nombre_a, alumnos: [] };
          clases.push(clase);
        }
        clase.alumnos.push(al);
      });
      clases.sort((a, b) => (a.hora_h || "").localeCompare(b.hora_h || ""));
      clases.forEach((c) => c.alumnos.sort((a, b) => (a.nomap_c || "").localeCompare(b.nomap_c || "")));
      return {
        dia,
        clases,
        totalAlumnos: new Set(delDia.map((al) => al.id_cliente)).size,
        pendientes: delDia.filter((al) => !al.pago_s).length,
      };
    })
    .filter((g) => g.clases.length > 0);

  // Día visible en las pestañas de alumnos (si el elegido ya no existe, el primero).
  const diaAlumnosActivo = alumnosPorDia.find((g) => g.dia === diaAlumnos) || alumnosPorDia[0];
  const clasesDelDia = diaAlumnosActivo?.clases || [];
  const todasLasClasesAbiertas =
    clasesDelDia.length > 0 && clasesDelDia.every((c) => clasesAbiertas.includes(c.id_horario));

  return (
    <div className="profesor-detalle">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <button className="btn btn-outline-secondary btn-sm mb-2" onClick={() => navigate("/admin/profesores")}>
            <i className="ri-arrow-left-line"></i> Volver
          </button>
          <h3 className="mb-0">
            {profesor.nomap_p}{" "}
            <span className={`badge ${profesor.activo_p ? "bg-success" : "bg-secondary"}`}>
              {profesor.activo_p ? "Activo" : "Inactivo"}
            </span>
          </h3>
          <small className="text-muted">DNI: {profesor.dni_u}</small>
        </div>
        <button className="btn btn-admin" onClick={() => navigate(`/admin/profesores/${id}/editar`)}>
          <i className="ri-pencil-fill"></i> Editar
        </button>
      </div>

      {/* DATOS PERSONALES */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <h6 className="fw-bold mb-3">Datos personales</h6>
          <div className="row">
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Dirección</small>
              {profesor.direccion_p || "—"}
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Teléfono</small>
              {profesor.telefono_p || "—"}
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Celular</small>
              {profesor.celular_p || "—"}
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Fecha de nacimiento</small>
              {profesor.fecha_nac_p ? new Date(profesor.fecha_nac_p).toLocaleDateString("es-AR") : "—"}
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Mail</small>
              {profesor.mail_p || "—"}
            </div>
          </div>
        </div>
      </div>

      {/* APTO MÉDICO — certificado físico entregado por el profesor */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h6 className="fw-bold mb-0">Apto médico (certificado físico)</h6>
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={() => abrirDialogoAptoMedico(
                { nombre: profesor.nomap_p, fecha_entrega_ficha_medica: profesor.fecha_entrega_ficha_medica },
                (fecha) => profesoresApi.setAptoMedico(id, fecha),
                cargarTodo
              )}
            >
              <i className="ri-pencil-fill"></i>{" "}
              {profesor.fecha_entrega_ficha_medica ? "Renovar / quitar" : "Registrar entrega"}
            </button>
          </div>
          <div className="row">
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Estado</small>
              <span className={`badge ${badgeAptoMedico(profesor.estado_ficha_medica).clase}`}>
                {badgeAptoMedico(profesor.estado_ficha_medica).texto}
              </span>
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Entregado el</small>
              {profesor.fecha_entrega_ficha_medica
                ? new Date(profesor.fecha_entrega_ficha_medica).toLocaleDateString("es-AR")
                : "—"}
            </div>
            <div className="col-md-4 mb-2">
              <small className="text-muted d-block">Vence el</small>
              {profesor.venc_ficha_medica
                ? new Date(profesor.venc_ficha_medica).toLocaleDateString("es-AR")
                : "—"}
            </div>
          </div>
        </div>
      </div>

      {/* CONTRATO VIGENTE */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h6 className="fw-bold mb-0">Contrato vigente</h6>
            <div className="d-flex gap-2">
              <button className="btn btn-sm btn-outline-secondary" onClick={() => setModalContrato(true)}>
                {contratoVigente?.id_contrato ? (
                  <><i className="ri-refresh-line"></i> Renovar contrato</>
                ) : (
                  <><i className="ri-add-line"></i> Nuevo contrato</>
                )}
              </button>
              {contratoVigente?.id_contrato && (
                <button className="btn btn-sm btn-outline-danger" onClick={handleRescindirContrato}>
                  <i className="ri-close-circle-line"></i> Rescindir contrato
                </button>
              )}
            </div>
          </div>
          {contratoVigente?.id_contrato ? (
            <>
              <div className="row mb-2">
                <div className="col-md-4">
                  <small className="text-muted d-block">Desde</small>
                  {new Date(contratoVigente.fecha_alta).toLocaleDateString("es-AR")}
                </div>
                <div className="col-md-4">
                  <small className="text-muted d-block">Vencimiento</small>
                  {contratoVigente.fecha_vencimiento
                    ? new Date(contratoVigente.fecha_vencimiento).toLocaleDateString("es-AR")
                    : "Sin plazo"}
                  {contratoVigente.dias_para_vencer != null && contratoVigente.dias_para_vencer < 0 && (
                    <span className="badge bg-danger ms-2">Vencido</span>
                  )}
                  {contratoVigente.dias_para_vencer != null && contratoVigente.dias_para_vencer >= 0 && contratoVigente.dias_para_vencer <= 30 && (
                    <span className="badge bg-warning text-dark ms-2">
                      Vence en {contratoVigente.dias_para_vencer} días
                    </span>
                  )}
                </div>
              </div>
              <small className="text-muted d-block mb-1">Condiciones</small>
              <ul className="mb-0 ps-3">
                {(contratoVigente.condiciones || []).map((c) => (
                  <li key={c.id_disciplina}>{c.disciplina} — {formatoModalidad(c)}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-muted mb-0">Este profesor no tiene contrato vigente.</p>
          )}
        </div>
      </div>

      <ModalContratoProfesor
        isOpen={modalContrato}
        onClose={() => setModalContrato(false)}
        profesorId={id}
        nombreProfesor={profesor.nomap_p}
        esRenovacion={!!contratoVigente?.id_contrato}
        onGuardado={cargarTodo}
      />

      {/* HORARIOS ASIGNADOS */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <h6 className="fw-bold mb-3">Horarios asignados</h6>
          {horarios.length > 0 ? (
            <>
              {/* Controles generales: quedan fuera del acordeón para que se vean
                  aunque la selección esté en un día cerrado. */}
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                <div className="form-check mb-0">
                  <input
                    id="horarios-todos"
                    type="checkbox"
                    className="form-check-input"
                    checked={horariosAQuitar.length === horarios.length}
                    onChange={(e) =>
                      setHorariosAQuitar(e.target.checked ? horarios.map((h) => h.id_horario) : [])
                    }
                  />
                  <label htmlFor="horarios-todos" className="form-check-label small">
                    Seleccionar todos ({horarios.length})
                  </label>
                </div>
                <div className="d-flex gap-2">
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() =>
                      setDiasAbiertos(
                        diasAbiertos.length === horariosPorDia.length ? [] : horariosPorDia.map((g) => g.dia),
                      )
                    }
                  >
                    {diasAbiertos.length === horariosPorDia.length ? "Cerrar todos" : "Abrir todos"}
                  </button>
                  {horariosAQuitar.length > 0 && (
                    <button
                      className="btn btn-sm btn-outline-danger"
                      onClick={handleQuitarHorariosSeleccionados}
                    >
                      <i className="ri-close-line"></i> Quitar seleccionados ({horariosAQuitar.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="accordion">
                {horariosPorDia.map(({ dia, lista }) => {
                  const abierto = diasAbiertos.includes(dia);
                  const marcados = lista.filter((h) => horariosAQuitar.includes(h.id_horario)).length;
                  return (
                    <div className="accordion-item" key={dia}>
                      <h2 className="accordion-header">
                        <button
                          type="button"
                          className={`accordion-button py-2 ${abierto ? "" : "collapsed"}`}
                          aria-expanded={abierto}
                          onClick={() => toggleDiaAbierto(dia)}
                        >
                          <span className="fw-semibold">{NOMBRE_DIA[dia] || dia}</span>
                          <span className="badge bg-secondary ms-2">
                            {lista.length} {lista.length === 1 ? "horario" : "horarios"}
                          </span>
                          {marcados > 0 && (
                            <span className="badge bg-danger ms-2">{marcados} seleccionado(s)</span>
                          )}
                        </button>
                      </h2>
                      {abierto && (
                        <div className="accordion-collapse collapse show">
                          <div className="accordion-body p-0">
                            <div className="table-responsive">
                              <table className="table table-sm table-hover align-middle mb-0">
                                <thead className="table-light">
                                  <tr>
                                    <th style={{ width: 32 }} className="ps-3">
                                      <input
                                        type="checkbox"
                                        className="form-check-input"
                                        title={`Seleccionar todos los del ${NOMBRE_DIA[dia] || dia}`}
                                        checked={marcados === lista.length}
                                        ref={(el) => {
                                          if (el) el.indeterminate = marcados > 0 && marcados < lista.length;
                                        }}
                                        onChange={(e) => toggleDiaAQuitar(lista, e.target.checked)}
                                      />
                                    </th>
                                    <th>Hora</th>
                                    <th>Disciplina</th>
                                    <th>Actividad</th>
                                    <th className="text-center">Quitar</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {lista.map((h) => (
                                    <tr key={h.id_horario}>
                                      <td className="ps-3">
                                        <input
                                          type="checkbox"
                                          className="form-check-input"
                                          checked={horariosAQuitar.includes(h.id_horario)}
                                          onChange={() => toggleHorarioAQuitar(h.id_horario)}
                                        />
                                      </td>
                                      <td className="fw-semibold">{h.hora_h?.slice(0, 5)}</td>
                                      <td>{h.nombre_d}</td>
                                      <td>{h.nombre_a}</td>
                                      <td className="text-center">
                                        <button
                                          className="btn btn-sm btn-outline-danger"
                                          onClick={() => handleQuitarHorario(h)}
                                          title="Quitar este horario"
                                        >
                                          <i className="ri-close-line"></i>
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-muted mb-0">No tiene horarios asignados.</p>
          )}
        </div>
      </div>

      {/* ALUMNOS QUE ASISTEN */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h6 className="fw-bold mb-0">Alumnos que asisten a sus horarios</h6>
            {clasesDelDia.length > 0 && (
              <button
                className="btn btn-sm btn-outline-secondary"
                onClick={() =>
                  setClasesAbiertas((prev) => {
                    const ids = clasesDelDia.map((c) => c.id_horario);
                    return todasLasClasesAbiertas
                      ? prev.filter((x) => !ids.includes(x))
                      : [...new Set([...prev, ...ids])];
                  })
                }
              >
                {todasLasClasesAbiertas ? "Cerrar todas" : "Abrir todas"}
              </button>
            )}
          </div>
          {alumnosPorDia.length > 0 ? (
            <>
              {/* PESTAÑAS: un día a la vez */}
              <ul className="nav nav-tabs nav-tabs-scroll mb-3 flex-nowrap">
                {alumnosPorDia.map(({ dia, totalAlumnos, pendientes }) => (
                  <li className="nav-item" key={dia}>
                    <button
                      type="button"
                      className={`nav-link text-nowrap ${diaAlumnosActivo.dia === dia ? "active fw-semibold" : ""}`}
                      onClick={() => setDiaAlumnos(dia)}
                      title={`${totalAlumnos} alumno(s)${pendientes ? ` · ${pendientes} cuota(s) pendiente(s)` : ""}`}
                    >
                      {NOMBRE_DIA[dia] || dia}
                      <span className="badge bg-secondary ms-2">{totalAlumnos}</span>
                      {pendientes > 0 && <span className="badge bg-danger ms-1">{pendientes}</span>}
                    </button>
                  </li>
                ))}
              </ul>

              {/* ACORDEÓN: una clase por panel */}
              <div className="accordion">
                {clasesDelDia.map((c) => {
                  const abierta = clasesAbiertas.includes(c.id_horario);
                  const pendientesClase = c.alumnos.filter((al) => !al.pago_s).length;
                  return (
                    <div className="accordion-item" key={c.id_horario}>
                      <h2 className="accordion-header">
                        <button
                          type="button"
                          className={`accordion-button py-2 ${abierta ? "" : "collapsed"}`}
                          aria-expanded={abierta}
                          onClick={() => toggleClaseAbierta(c.id_horario)}
                        >
                          <span className="fw-semibold me-1">{c.hora_h?.slice(0, 5)}</span>
                          · {c.nombre_a}
                          <span className="text-muted small ms-1">({c.nombre_d})</span>
                          <span className="badge bg-secondary ms-2">
                            {c.alumnos.length} {c.alumnos.length === 1 ? "alumno" : "alumnos"}
                          </span>
                          {pendientesClase > 0 && (
                            <span className="badge bg-danger ms-2">
                              {pendientesClase} {pendientesClase === 1 ? "pendiente" : "pendientes"}
                            </span>
                          )}
                        </button>
                      </h2>
                      {abierta && c.alumnos.length === 0 && (
                        <div className="accordion-collapse collapse show">
                          <div className="accordion-body py-2 text-muted small">
                            Todavía no hay alumnos en esta clase.
                          </div>
                        </div>
                      )}
                      {abierta && c.alumnos.length > 0 && (
                        <div className="accordion-collapse collapse show">
                          <div className="accordion-body p-0">
                            <div className="table-responsive">
                              <table className="table table-sm table-hover align-middle mb-0">
                                <thead className="table-light">
                                  <tr>
                                    <th className="ps-3">Alumno</th>
                                    <th>DNI</th>
                                    <th className="text-center">Cuota</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {c.alumnos.map((al) => (
                                    <tr key={`${al.id_horario}-${al.id_cliente}`}>
                                      <td className="ps-3">{al.nomap_c}</td>
                                      <td>{al.dni_u}</td>
                                      <td className="text-center">
                                        <span className={`badge ${al.pago_s ? "bg-success" : "bg-danger"}`}>
                                          {al.pago_s ? "Pagado" : "Pendiente"}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-muted mb-0">No tiene horarios asignados, así que no hay alumnos para mostrar.</p>
          )}
        </div>
      </div>

      {/* HISTORIAL DE CONTRATOS */}
      <div className="card admin-card mb-4">
        <div className="card-body">
          <h6 className="fw-bold mb-3">Historial de contratos</h6>
          {contratos.length > 0 ? (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th>Estado</th>
                    <th>Tipo de baja</th>
                    <th>Motivo</th>
                    <th>Condiciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ultimosContratos.map((c) => (
                    <tr key={c.id_contrato}>
                      <td className="small">{new Date(c.fecha_alta).toLocaleDateString("es-AR")}</td>
                      <td className="small">
                        {c.fecha_vencimiento ? new Date(c.fecha_vencimiento).toLocaleDateString("es-AR") : "Sin plazo"}
                      </td>
                      <td>{estadoBadgeContrato(c.estado)}</td>
                      <td className="small">{c.tipo_baja || "—"}</td>
                      <td className="small">{c.motivo_baja || "—"}</td>
                      <td className="small">
                        {c.condiciones.map((cond) => (
                          <div key={cond.id_disciplina}>{cond.disciplina}: {formatoModalidad(cond)}</div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted mb-0">Sin historial de contratos.</p>
          )}
        </div>
      </div>

      {/* HISTORIAL DE PAGOS */}
      <div className="card admin-card">
        <div className="card-body">
          <h6 className="fw-bold mb-3">Historial de pagos de sueldo</h6>
          {pagos.length > 0 ? (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Mes</th>
                    <th className="text-end">Monto</th>
                    <th>Medio de pago</th>
                    <th>Comprobante</th>
                    <th>Fecha de pago</th>
                  </tr>
                </thead>
                <tbody>
                  {ultimosPagos.map((p) => (
                    <tr key={p.id_sueldo}>
                      <td>{p.mes}</td>
                      <td className="text-end">
                        ${parseFloat(p.monto).toLocaleString("es-AR", { minimumFractionDigits: 2 })}
                      </td>
                      <td>{p.medio_pago}</td>
                      <td>{p.numero_comprobante || "—"}</td>
                      <td>{new Date(p.fecha_pago).toLocaleDateString("es-AR")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted mb-0">Sin pagos registrados todavía.</p>
          )}
        </div>
      </div>
    </div>
  );
}
