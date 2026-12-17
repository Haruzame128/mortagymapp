// Una inscripción puede tener varios horarios (uno por día de la semana).
// La API los manda en `horarios` ([{ id_horario, dia_h, hora_h, profesor }]);
// si no vinieran (datos viejos), se usa el horario principal dia_h/hora_h.
export function horariosDeInscripcion(i) {
  if (Array.isArray(i?.horarios) && i.horarios.length > 0) return i.horarios
  if (i?.dia_h && i?.hora_h) return [{ id_horario: i.id_horario, dia_h: i.dia_h, hora_h: i.hora_h, profesor: i.profesor }]
  return []
}

// Payload para la API: una inscripción por actividad agregada, con todos sus
// horarios. La API crea un solo período y un solo cobro por cada una (no uno
// por horario, que era lo que cobraba N veces una actividad de N días).
export function armarInscripcionesPayload(inscAgregadas) {
  return inscAgregadas.map(i => ({
    id_actividad: i.id_actividad,
    id_horarios: i.id_horarios || [],
    cantidad_dias: i.cantidad_dias,
    tipo_pago: i.tipo_pago,
    pago: i.pago,
    permiso_salida: i.permiso_salida,
    permiso_fotos_redes: i.permiso_fotos_redes,
    con_profesor: i.con_profesor,
  }))
}

// "Lunes 09:00 / Miercoles 09:00" (con profesor si se pide) o '—'.
export function textoHorarios(i, { conProfesor = false, sufijo = '' } = {}) {
  const hs = horariosDeInscripcion(i)
  if (hs.length === 0) return '—'
  return hs
    .map(h => `${h.dia_h} ${String(h.hora_h).slice(0, 5)}${sufijo}${conProfesor && h.profesor ? ` — ${h.profesor}` : ''}`)
    .join(' / ')
}
