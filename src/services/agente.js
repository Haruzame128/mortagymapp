// Agente local (huella-agent-electron): lectores de huella y molinete de esta PC.
export const AGENT = "http://localhost:3001";

// Avisa que cambiaron las huellas para que las vuelva a descargar. Si esta PC
// no tiene agente no pasa nada: cada agente también sincroniza solo.
export const sincronizarAgente = () =>
  fetch(`${AGENT}/api/sync`, { method: "POST" }).then(() => {}, () => {});

// Espera la próxima llave que se pase por el molinete y devuelve su código.
export async function capturarLlave(signal) {
  let res;
  try {
    res = await fetch(`${AGENT}/api/llave/capturar`, { method: "POST", signal });
  } catch {
    throw new Error("El agente del molinete no está activo en esta PC.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.llave) throw new Error(data.error || "No se pudo leer la llave.");
  return data.llave;
}
