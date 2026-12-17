import { vi, describe, it, expect, beforeEach } from "vitest";

vi.hoisted(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(() => Promise.resolve({ isConfirmed: true })) },
}));
vi.mock("../../services/api", () => ({
  clientesApi: {
    getById: vi.fn(), create: vi.fn(), update: vi.fn(), updateFicha: vi.fn(),
    addHuella: vi.fn(), addInscripciones: vi.fn(),
  },
  disciplinasApi: { getAll: vi.fn() },
  actividadesApi: { getByDisciplina: vi.fn() },
  horariosApi: { getByActividad: vi.fn() },
  fichaConfigApi: { get: vi.fn() },
}));
vi.mock("../../hooks/useHuellaEnrollment", () => ({
  useHuellaEnrollment: () => ({ status: "idle", step: 0, template: null, error: null, start: vi.fn(), cancel: vi.fn(), retry: vi.fn() }),
}));
vi.mock("../../utils/generarFichaInscripcionPDF", () => ({
  default: vi.fn(),
  normalizarInscripcionExistente: (i) => i,
}));

import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import { clientesApi, disciplinasApi, actividadesApi, horariosApi, fichaConfigApi } from "../../services/api";
import NuevoAlumno from "../../pages/admin/NuevoAlumno";

const Ubicacion = () => <div data-testid="loc">{useLocation().pathname}</div>;

const renderAt = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/nuevo-alumno" element={<NuevoAlumno />} />
        <Route path="/recepcion/inscripcion" element={<NuevoAlumno />} />
        <Route path="*" element={<Ubicacion />} />
      </Routes>
    </MemoryRouter>,
  );

const field = (name) => document.querySelector(`[name=${name}]`);
const enviar = () => fireEvent.submit(document.querySelector("form"));

beforeEach(() => {
  vi.clearAllMocks();
  disciplinasApi.getAll.mockResolvedValue([]);
  actividadesApi.getByDisciplina.mockResolvedValue([]);
  horariosApi.getByActividad.mockResolvedValue([]);
  fichaConfigApi.get.mockResolvedValue(null);
  window.alert = vi.fn();
});

describe("NuevoAlumno / FichaInscripcion", () => {
  it("alta: muestra la ficha vacia sin consultar al cliente", async () => {
    renderAt("/admin/nuevo-alumno");
    expect(await screen.findByText("Ficha de Datos Cliente")).toBeInTheDocument();
    expect(clientesApi.getById).not.toHaveBeenCalled();
  });

  it("edicion: spinner y luego precarga datos del cliente", async () => {
    clientesApi.getById.mockResolvedValue({
      nomap_c: "Juan Pérez", dni_u: 30123456, direccion_c: "Calle 1", telefono_c: "3511234567",
      fecha_nac_c: "1990-05-03T00:00:00.000Z", inscripciones: [], ficha_medica: null,
    });
    renderAt("/admin/nuevo-alumno?id=7");
    expect(document.querySelector(".spinner-border")).toBeInTheDocument();
    expect(await screen.findByText("Editar Cliente")).toBeInTheDocument();
    expect(clientesApi.getById).toHaveBeenCalledWith("7");
    expect(field("apellidoNombre")).toHaveValue("Juan Pérez");
    expect(field("dni")).toBeDisabled();
    expect(field("fechaNacimiento")).toHaveValue("1990-05-03");
  });

  it("edicion: guardar actualiza datos+ficha y vuelve al listado de admin", async () => {
    clientesApi.getById.mockResolvedValue({
      nomap_c: "Juan Pérez", dni_u: 30123456, inscripciones: [], ficha_medica: null,
    });
    clientesApi.update.mockResolvedValue({});
    clientesApi.updateFicha.mockResolvedValue({});
    renderAt("/admin/nuevo-alumno?id=7");
    await screen.findByText("Editar Cliente");
    enviar();
    await waitFor(() => expect(clientesApi.update).toHaveBeenCalledWith(7, expect.objectContaining({
      nombre_apellido: "Juan Pérez", direccion: null, telefono: null, fecha_nac: null,
    })));
    expect(clientesApi.updateFicha).toHaveBeenCalledWith(7, expect.any(Object));
    expect(clientesApi.addInscripciones).not.toHaveBeenCalled();
    expect(await screen.findByTestId("loc")).toHaveTextContent("/admin/alumnos");
  });

  it("desde /recepcion vuelve a /recepcion/usuarios", async () => {
    clientesApi.create.mockResolvedValue({ id_cliente: 1, nombre_apellido: "Ana" });
    renderAt("/recepcion/inscripcion");
    await screen.findByText("Ficha de Datos Cliente");
    fireEvent.change(field("apellidoNombre"), { target: { name: "apellidoNombre", value: "Ana" } });
    fireEvent.change(field("dni"), { target: { name: "dni", value: "30111222" } });
    enviar();
    expect(await screen.findByTestId("loc")).toHaveTextContent("/recepcion/usuarios");
  });

  it("alta: valida nombre y DNI antes de llamar a la API", async () => {
    renderAt("/admin/nuevo-alumno");
    await screen.findByText("Ficha de Datos Cliente");
    enviar();
    expect(Swal.fire).toHaveBeenCalledWith("Revisá los datos personales", expect.any(String), "warning");
    expect(screen.getByText("El nombre y apellido es obligatorio")).toBeInTheDocument();
    expect(screen.getByText("El DNI es obligatorio")).toBeInTheDocument();
    expect(clientesApi.create).not.toHaveBeenCalled();
  });

  it("alta: rechaza DNI corto, telefonos invalidos y fecha futura", async () => {
    renderAt("/admin/nuevo-alumno");
    await screen.findByText("Ficha de Datos Cliente");
    fireEvent.change(field("apellidoNombre"), { target: { name: "apellidoNombre", value: "Ana" } });
    fireEvent.change(field("dni"), { target: { name: "dni", value: "123" } });
    fireEvent.change(field("telefono1"), { target: { name: "telefono1", value: "12" } });
    fireEvent.change(field("telefonoEmergencia"), { target: { name: "telefonoEmergencia", value: "12" } });
    fireEvent.change(field("fechaNacimiento"), { target: { name: "fechaNacimiento", value: "2999-01-01" } });
    enviar();
    expect(screen.getByText("Ingresá un DNI válido (7 u 8 dígitos)")).toBeInTheDocument();
    expect(screen.getAllByText("Ingresá un teléfono válido")).toHaveLength(2);
    expect(screen.getByText("La fecha de nacimiento no puede ser futura")).toBeInTheDocument();
    expect(clientesApi.create).not.toHaveBeenCalled();
  });

  it("alta valida: envia DNI entero, contrasena=DNI y omite opcionales vacios", async () => {
    clientesApi.create.mockResolvedValue({ id_cliente: 1, nombre_apellido: "Ana Gómez" });
    renderAt("/admin/nuevo-alumno");
    await screen.findByText("Ficha de Datos Cliente");
    fireEvent.change(field("apellidoNombre"), { target: { name: "apellidoNombre", value: "Ana Gómez" } });
    fireEvent.change(field("dni"), { target: { name: "dni", value: "30111222" } });
    enviar();
    await waitFor(() => expect(clientesApi.create).toHaveBeenCalledTimes(1));
    const body = clientesApi.create.mock.calls[0][0];
    expect(body).toMatchObject({
      dni: 30111222, nombre_apellido: "Ana Gómez", contrasena: "30111222", inscripciones: [],
    });
    expect(body.direccion).toBeUndefined();
    expect(body.ficha_medica).toBeDefined();
  });

  it("alta: si la API falla muestra el error y no navega", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    clientesApi.create.mockRejectedValue(new Error("DNI duplicado"));
    renderAt("/admin/nuevo-alumno");
    await screen.findByText("Ficha de Datos Cliente");
    fireEvent.change(field("apellidoNombre"), { target: { name: "apellidoNombre", value: "Ana" } });
    fireEvent.change(field("dni"), { target: { name: "dni", value: "30111222" } });
    enviar();
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "DNI duplicado", "error"));
    expect(screen.queryByTestId("loc")).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it("variable con N dias: UNA inscripcion con los N horarios (un solo periodo y un solo cobro)", async () => {
    const user = userEvent.setup();
    disciplinasApi.getAll.mockResolvedValue([
      { id_disciplina: 1, nombre_d: "Musculación", activo_d: true, precio_2: 20000 },
    ]);
    actividadesApi.getByDisciplina.mockResolvedValue([
      { id_actividad: 5, nombre_a: "Sala", activo_a: true, tipo_a: "variable" },
    ]);
    horariosApi.getByActividad.mockResolvedValue([
      { id_horario: 100, dia_h: "Lunes", hora_h: "18:00:00", cupo_actual: 1, cupo_maximo: 10 },
      // int8 de Postgres llega como string: "3" < "10" es false como texto
      { id_horario: 101, dia_h: "Martes", hora_h: "18:00:00", cupo_actual: "3", cupo_maximo: "10" },
    ]);
    clientesApi.create.mockResolvedValue({ id_cliente: 1, nombre_apellido: "Ana" });

    renderAt("/admin/nuevo-alumno");
    await screen.findByText("Ficha de Datos Cliente");
    fireEvent.change(field("apellidoNombre"), { target: { name: "apellidoNombre", value: "Ana" } });
    fireEvent.change(field("dni"), { target: { name: "dni", value: "30111222" } });

    await screen.findByRole("option", { name: "Musculación" });
    await user.selectOptions(screen.getByDisplayValue("Seleccionar disciplina"), "1");
    await screen.findByRole("option", { name: "Sala" });
    await user.selectOptions(screen.getByDisplayValue("Seleccionar actividad"), "5");
    await user.selectOptions((await screen.findByRole("option", { name: "2 días" })).closest("select"), "2");
    await screen.findByText("Valor mensual");
    const [dia1, dia2] = screen.getAllByDisplayValue(/Día \d/);
    await user.selectOptions(dia1, "Lunes");
    await user.selectOptions(dia2, "Martes");
    const horas = screen.getAllByDisplayValue("Seleccionar hora");
    await user.selectOptions(horas[0], "100");
    await user.selectOptions(horas[1], "101");
    // marcar pago recibido
    const checkPago = document.querySelectorAll('input[type="checkbox"]');
    await user.click(Array.from(checkPago).find((c) => c.parentElement.textContent.includes("Pago")) || checkPago[0]);
    await user.click(screen.getByRole("button", { name: /Agregar actividad/ }));
    enviar();
    await waitFor(() => expect(clientesApi.create).toHaveBeenCalled());
    const { inscripciones } = clientesApi.create.mock.calls[0][0];
    expect(inscripciones).toHaveLength(1);
    expect(inscripciones[0]).toMatchObject({ id_actividad: 5, id_horarios: [100, 101], cantidad_dias: 2, pago: true });
  });

  // BUG documentado: si falla la carga del cliente en edicion, se muestra el
  // formulario de edicion VACIO (modoEdicion=true, datosIniciales=null) tras un alert().
  it.fails("si falla getById no deberia mostrar el formulario de edicion vacio", async () => {
    clientesApi.getById.mockRejectedValue(new Error("404"));
    renderAt("/admin/nuevo-alumno?id=7");
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("404"));
    expect(screen.queryByText("Editar Cliente")).not.toBeInTheDocument();
  });
});
