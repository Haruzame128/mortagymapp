import { vi, describe, it, expect, beforeEach } from "vitest";

vi.hoisted(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(() => Promise.resolve({ isConfirmed: true })) },
}));
vi.mock("../../services/api.js", () => ({
  sueldosApi: { getSueldos: vi.fn(), getHistorial: vi.fn(), registrarPago: vi.fn() },
}));

import { render, screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Swal from "sweetalert2";
import { sueldosApi } from "../../services/api.js";
import Sueldos from "../../pages/admin/Sueldos";

const SUELDOS = [
  {
    profesor_id: 1, profesor_nombre: "Laura", clientes_pagos: 4, monto: 10000, estado: "Pagado",
    condiciones: [{ disciplina: "Natación", modalidad: "porcentaje", valor: 40 }],
  },
  {
    profesor_id: 2, profesor_nombre: "Carlos", clientes_pagos: 0, monto: 2500.5, estado: "Pendiente",
    condiciones: [{ disciplina: "Yoga", modalidad: "por_hora", valor: 500 }],
  },
];

const renderPage = () => render(<MemoryRouter><Sueldos /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  sueldosApi.getSueldos.mockResolvedValue(SUELDOS);
  sueldosApi.getHistorial.mockResolvedValue([]);
});

describe("Sueldos", () => {
  it("pide el mes calendario actual (primer y ultimo dia)", async () => {
    renderPage();
    await screen.findByText("Laura");
    const { desde, hasta } = sueldosApi.getSueldos.mock.calls[0][0];
    const hoy = new Date();
    const ult = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
    const pref = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
    expect(desde).toBe(`${pref}-01`);
    expect(hasta).toBe(`${pref}-${String(ult).padStart(2, "0")}`);
  });

  it("calcula total a pagar, pagado y pendiente", async () => {
    renderPage();
    await screen.findByText("Laura");
    const card = (titulo) => screen.getByText(titulo, { selector: "h6" }).closest(".card");
    expect(within(card("Total a Pagar")).getByText("$12.500,50")).toBeInTheDocument();
    expect(within(card("Total Pagado")).getByText("$10.000,00")).toBeInTheDocument();
    expect(within(card("Pendiente")).getByText("$2.500,50")).toBeInTheDocument();
  });

  it("muestra las condiciones por modalidad y estado; Pagar solo en pendientes", async () => {
    renderPage();
    await screen.findByText("Laura");
    expect(screen.getByText("Natación: 40%")).toBeInTheDocument();
    expect(screen.getByText("Yoga: $500/h")).toBeInTheDocument();
    expect(screen.getAllByTitle("Pagar sueldo")).toHaveLength(1);
    expect(screen.getByTitle("Sueldo ya pagado")).toBeDisabled();
  });

  it("estado vacio y error de carga", async () => {
    sueldosApi.getSueldos.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/No hay profesores o no hay cálculo/)).toBeInTheDocument();
  });

  it("si el calculo falla muestra Swal", async () => {
    sueldosApi.getSueldos.mockRejectedValue(new Error("rango inválido"));
    renderPage();
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "rango inválido", "error"));
  });

  it("el historial falla en silencio sin romper la pantalla", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    sueldosApi.getHistorial.mockRejectedValue(new Error("x"));
    renderPage();
    expect(await screen.findByText("Laura")).toBeInTheDocument();
    expect(screen.getByText("Sin historial")).toBeInTheDocument();
    spy.mockRestore();
  });

  it("registra el pago enviando desde/hasta del rango y datos del profesor", async () => {
    const user = userEvent.setup();
    sueldosApi.registrarPago.mockResolvedValue({});
    renderPage();
    await screen.findByText("Carlos");
    await user.click(screen.getByTitle("Pagar sueldo"));
    const dlg = await screen.findByRole("dialog");
    await user.selectOptions(within(dlg).getByRole("combobox"), "Transferencia");
    await user.type(dlg.querySelector("[name=numero_comprobante]"), "TRF-1");
    await user.click(within(dlg).getByRole("button", { name: /Confirmar pago/i }));
    await waitFor(() => expect(sueldosApi.registrarPago).toHaveBeenCalledTimes(1));
    const body = sueldosApi.registrarPago.mock.calls[0][0];
    const { desde, hasta } = sueldosApi.getSueldos.mock.calls[0][0];
    expect(body).toMatchObject({
      profesor_id: 2, profesor_nombre: "Carlos", monto: 2500.5, medio_pago: "Transferencia",
      numero_comprobante: "TRF-1", desde, hasta,
    });
    expect(body.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Éxito", "Sueldo pagado correctamente", "success"));
    // recarga
    await waitFor(() => expect(sueldosApi.getSueldos.mock.calls.length).toBeGreaterThan(1));
  });

  it("si el pago falla muestra el error de la API", async () => {
    const user = userEvent.setup();
    sueldosApi.registrarPago.mockRejectedValue(new Error("Ya existe un pago"));
    renderPage();
    await screen.findByText("Carlos");
    await user.click(screen.getByTitle("Pagar sueldo"));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: /Confirmar pago/i }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "Ya existe un pago", "error"));
  });

  it("cambiar 'desde' reconsulta con el nuevo rango", async () => {
    renderPage();
    await screen.findByText("Laura");
    const inputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(inputs[0], { target: { value: "2026-01-05" } });
    await waitFor(() =>
      expect(sueldosApi.getSueldos).toHaveBeenLastCalledWith(expect.objectContaining({ desde: "2026-01-05" })),
    );
  });

  // BUG documentado: mientras recarga, la pagina entera se reemplaza por un
  // spinner y los inputs de fecha se desmontan (se pierde el foco al elegir fechas).
  it.fails("los selectores de fecha siguen montados mientras recarga", async () => {
    renderPage();
    await screen.findByText("Laura");
    let resolver;
    sueldosApi.getSueldos.mockReturnValue(new Promise((r) => { resolver = r; }));
    fireEvent.change(document.querySelectorAll('input[type="date"]')[0], { target: { value: "2026-01-05" } });
    await waitFor(() => expect(sueldosApi.getSueldos).toHaveBeenCalledTimes(2));
    expect(document.querySelectorAll('input[type="date"]').length).toBe(2);
    resolver([]);
  });

  // BUG documentado: el boton Pagar se ofrece con monto 0 pero la API rechaza (!monto => 400).
  it.fails("no ofrece pagar un sueldo de monto 0", async () => {
    sueldosApi.getSueldos.mockResolvedValue([{ ...SUELDOS[1], monto: 0 }]);
    renderPage();
    await screen.findByText("Carlos");
    expect(screen.queryByTitle("Pagar sueldo")).not.toBeInTheDocument();
  });
});
