import { vi, describe, it, expect, beforeEach } from "vitest";

vi.hoisted(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(() => Promise.resolve({ isConfirmed: true })) },
}));
vi.mock("../../services/api", () => ({
  clientesApi: { getAll: vi.fn(), getById: vi.fn(), renovarInscripcion: vi.fn() },
}));

import { render, screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Swal from "sweetalert2";
import { clientesApi } from "../../services/api";
import Renovacion from "../../pages/recepcion/Renovacion";

const CLIENTES = [
  { id_cliente: 7, dni_u: 30123456, nomap_c: "Juan Pérez" },
  { id_cliente: 8, dni_u: 28000111, nomap_c: "Ana Gómez" },
];
const DETALLE = {
  id_cliente: 7, dni_u: 30123456, nomap_c: "Juan Pérez",
  inscripciones: [
    {
      id_inscripto: 55, nombre_d: "Natación", nombre_a: "Natación adultos", id_disciplina: 3,
      dia_h: "Lunes", hora_h: "18:00:00", cantidad_dias: 2, entradas_restantes: 3, entradas_totales: 8,
      pago_s: false, fecha_s: "2026-09-10", con_profesor: true,
    },
  ],
};

const renderPage = (url = "/recepcion/renovacion") =>
  render(<MemoryRouter initialEntries={[url]}><Renovacion /></MemoryRouter>);

const buscar = (valor) => {
  fireEvent.change(screen.getByPlaceholderText("DNI del alumno"), { target: { value: valor } });
  fireEvent.submit(screen.getByPlaceholderText("DNI del alumno").closest("form"));
};

beforeEach(() => {
  vi.clearAllMocks();
  clientesApi.getAll.mockResolvedValue(CLIENTES);
  clientesApi.getById.mockResolvedValue(DETALLE);
});

describe("Renovacion", () => {
  it("DNI no numerico no consulta nada", async () => {
    renderPage();
    await waitFor(() => expect(clientesApi.getAll).toHaveBeenCalled());
    buscar("12.5");
    expect(Swal.fire).toHaveBeenCalledWith("DNI inválido", "Ingresá solo números", "warning");
    expect(clientesApi.getById).not.toHaveBeenCalled();
  });

  it("DNI vacio no hace nada", async () => {
    renderPage();
    buscar("  ");
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  it("DNI inexistente avisa", async () => {
    renderPage();
    await waitFor(() => expect(clientesApi.getAll).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    buscar("99999999");
    expect(Swal.fire).toHaveBeenCalledWith("Sin resultados", expect.stringContaining("99999999"), "warning");
  });

  it("encuentra por DNI, trae el detalle y lista las inscripciones", async () => {
    renderPage();
    await new Promise((r) => setTimeout(r, 0));
    buscar("30123456");
    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();
    expect(clientesApi.getById).toHaveBeenCalledWith(7);
    expect(screen.getByText("Lunes 18:00")).toBeInTheDocument();
    expect(screen.getByText("3/8")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
  });

  it("?id= precarga el cliente sin buscar por DNI", async () => {
    renderPage("/recepcion/renovacion?id=7");
    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();
    expect(clientesApi.getById).toHaveBeenCalledWith("7");
  });

  it("cliente sin inscripciones muestra mensaje", async () => {
    clientesApi.getById.mockResolvedValue({ ...DETALLE, inscripciones: [] });
    renderPage("/recepcion/renovacion?id=7");
    expect(await screen.findByText(/no tiene inscripciones activas/)).toBeInTheDocument();
  });

  it("error al cargar detalle muestra Swal", async () => {
    clientesApi.getById.mockRejectedValue(new Error("no existe"));
    renderPage("/recepcion/renovacion?id=7");
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "no existe", "error"));
  });

  it("renueva con POST a la inscripcion correcta y refresca", async () => {
    const user = userEvent.setup();
    clientesApi.renovarInscripcion.mockResolvedValue({ monto: 12000 });
    renderPage("/recepcion/renovacion?id=7");
    await user.click(await screen.findByRole("button", { name: /Renovar/ }));
    const dlg = await screen.findByRole("dialog");
    // precarga cantidad_dias de la inscripcion
    expect(within(dlg).getAllByRole("combobox")[0]).toHaveValue("2");
    await user.selectOptions(within(dlg).getAllByRole("combobox")[0], "3");
    await user.click(within(dlg).getByRole("button", { name: /Confirmar renovación/ }));
    await waitFor(() => expect(clientesApi.renovarInscripcion).toHaveBeenCalledTimes(1));
    const [idCliente, idInsc, payload] = clientesApi.renovarInscripcion.mock.calls[0];
    expect(idCliente).toBe("7");
    expect(idInsc).toBe(55);
    expect(payload).toMatchObject({ cantidad_dias: 3, tipo_pago: "efectivo", pago: true });
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("¡Renovado!", expect.stringContaining("12.000"), "success"));
    expect(clientesApi.getById).toHaveBeenCalledTimes(2);
  });

  it("si la renovacion falla muestra el error", async () => {
    const user = userEvent.setup();
    clientesApi.renovarInscripcion.mockRejectedValue(new Error("Inscripción no encontrada"));
    renderPage("/recepcion/renovacion?id=7");
    await user.click(await screen.findByRole("button", { name: /Renovar/ }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: /Confirmar renovación/ }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "Inscripción no encontrada", "error"));
  });

  // BUG documentado: Renovacion no le pasa `disciplinas` al modal, por lo que
  // nunca ofrece "Con profesor" y siempre manda con_profesor: null, pisando la
  // modalidad de la inscripcion (Natación con profesor se cobra al precio base).
  it.fails("conserva con_profesor=true de la inscripcion al renovar", async () => {
    const user = userEvent.setup();
    clientesApi.renovarInscripcion.mockResolvedValue({ monto: 1 });
    renderPage("/recepcion/renovacion?id=7");
    await user.click(await screen.findByRole("button", { name: /Renovar/ }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: /Confirmar renovación/ }));
    await waitFor(() => expect(clientesApi.renovarInscripcion).toHaveBeenCalled());
    expect(clientesApi.renovarInscripcion.mock.calls[0][2].con_profesor).toBe(true);
  });
});
