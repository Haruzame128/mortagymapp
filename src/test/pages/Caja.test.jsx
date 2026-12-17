import { vi, describe, it, expect, beforeEach } from "vitest";

vi.hoisted(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(() => Promise.resolve({ isConfirmed: true })) },
}));
vi.mock("../../services/api", () => ({
  movimientosApi: { getAll: vi.fn(), create: vi.fn(), getCategorias: vi.fn() },
}));

import { render, screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Swal from "sweetalert2";
import { movimientosApi } from "../../services/api";
import Caja from "../../pages/recepcion/Caja";

const MOVS = [
  {
    id_movimiento: 1, tipo_m: "Ingreso", categoria: "Cuota", descripcion_m: "Cuota Juan",
    monto_m: "1500.50", usuario_nombre: "Ana", dni_u: 111, creado_en: "2026-10-01T15:00:00Z",
  },
  {
    id_movimiento: 2, tipo_m: "Egreso", categoria: "Limpieza", descripcion_m: "Lavandina",
    monto_m: "300", usuario_nombre: "Ana", dni_u: 111, creado_en: "2026-10-02T15:00:00Z",
  },
];
const CATS = [
  { id_categoria: 1, nombre_cm: "Cuota", tipo_cm: "Ingreso" },
  { id_categoria: 2, nombre_cm: "Limpieza", tipo_cm: "Egreso" },
  { id_categoria: 3, nombre_cm: "Sueldo", tipo_cm: "Egreso" },
];

beforeEach(() => {
  vi.clearAllMocks();
  movimientosApi.getAll.mockResolvedValue(MOVS);
  movimientosApi.getCategorias.mockResolvedValue(CATS);
});

describe("Caja (recepcion)", () => {
  it("carga sin filtros y renderiza movimientos con monto formateado", async () => {
    render(<Caja />);
    expect(await screen.findByText("Cuota Juan")).toBeInTheDocument();
    expect(movimientosApi.getAll).toHaveBeenCalledWith(undefined, undefined, undefined);
    expect(screen.getByText("$1.500,50")).toBeInTheDocument();
    expect(screen.getByText("Lavandina")).toBeInTheDocument();
  });

  it("estado vacio", async () => {
    movimientosApi.getAll.mockResolvedValue([]);
    render(<Caja />);
    expect(await screen.findByText("No hay datos para mostrar")).toBeInTheDocument();
  });

  it("error de carga muestra Swal y no deja el spinner", async () => {
    movimientosApi.getAll.mockRejectedValue(new Error("sin conexión"));
    render(<Caja />);
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "sin conexión", "error"));
    expect(document.querySelector(".spinner-border")).toBeNull();
  });

  it("filtrar por tipo vuelve a consultar con (tipo, desde, hasta) en orden", async () => {
    const user = userEvent.setup();
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.selectOptions(screen.getByDisplayValue("-- Todos --"), "Egreso");
    await waitFor(() => expect(movimientosApi.getAll).toHaveBeenLastCalledWith("Egreso", undefined, undefined));
    fireEvent.change(document.querySelector("[name=fecha_desde]"), { target: { name: "fecha_desde", value: "2026-10-01" } });
    await waitFor(() => expect(movimientosApi.getAll).toHaveBeenLastCalledWith("Egreso", "2026-10-01", undefined));
  });

  it("limpiar filtros resetea y reconsulta sin parametros", async () => {
    const user = userEvent.setup();
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.selectOptions(screen.getByDisplayValue("-- Todos --"), "Ingreso");
    await waitFor(() => expect(movimientosApi.getAll).toHaveBeenLastCalledWith("Ingreso", undefined, undefined));
    await user.click(screen.getByRole("button", { name: /Limpiar/ }));
    await waitFor(() => expect(movimientosApi.getAll).toHaveBeenLastCalledWith(undefined, undefined, undefined));
  });

  it("el modal de Egreso solo ofrece categorias de egreso", async () => {
    const user = userEvent.setup();
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.click(screen.getByRole("button", { name: /Egreso/ }));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByRole("option", { name: "Limpieza" });
    expect(within(dlg).queryByRole("option", { name: "Cuota" })).not.toBeInTheDocument();
  });

  it("registra un movimiento con el payload que espera la API", async () => {
    const user = userEvent.setup();
    movimientosApi.create.mockResolvedValue({});
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.click(screen.getByRole("button", { name: /Ingreso/ }));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByRole("option", { name: "Cuota" });
    const [selCat, selMedio] = within(dlg).getAllByRole("combobox");
    await user.selectOptions(selCat, "1");
    await user.type(dlg.querySelector("[name=descripcion]"), "Cuota Pedro");
    await user.type(dlg.querySelector("[name=monto_m]"), "2500");
    await user.selectOptions(selMedio, "Transferencia");
    fireEvent.submit(dlg.querySelector("form"));
    await waitFor(() => expect(movimientosApi.create).toHaveBeenCalledTimes(1));
    const payload = movimientosApi.create.mock.calls[0][0];
    expect(payload).toMatchObject({
      id_categoria: 1, descripcion_m: "Cuota Pedro", monto_m: 2500,
      medio_pago_m: "Transferencia", tipo_m: "Ingreso",
    });
    expect(payload.fecha_m).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Éxito", "Movimiento registrado correctamente", "success"));
  });

  it("valida categoria, descripcion y monto antes de enviar", async () => {
    const user = userEvent.setup();
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.click(screen.getByRole("button", { name: /Ingreso/ }));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByRole("option", { name: "Cuota" });
    fireEvent.submit(dlg.querySelector("form"));
    expect(Swal.fire).toHaveBeenCalledWith("Error", "Selecciona una categoría", "error");
    await user.selectOptions(within(dlg).getAllByRole("combobox")[0], "1");
    fireEvent.submit(dlg.querySelector("form"));
    expect(Swal.fire).toHaveBeenCalledWith("Error", "Ingresá una descripción", "error");
    await user.type(dlg.querySelector("[name=descripcion]"), "   ");
    fireEvent.submit(dlg.querySelector("form"));
    await user.clear(dlg.querySelector("[name=descripcion]"));
    await user.type(dlg.querySelector("[name=descripcion]"), "algo");
    fireEvent.change(dlg.querySelector("[name=monto_m]"), { target: { name: "monto_m", value: "-5" } });
    fireEvent.submit(dlg.querySelector("form"));
    expect(Swal.fire).toHaveBeenCalledWith("Error", "Ingresá un monto mayor a 0", "error");
    expect(movimientosApi.create).not.toHaveBeenCalled();
  });

  // BUG documentado: ModalMovimiento llama onClose() justo despues de onSubmit()
  // sin esperar el resultado; si la API falla se pierde lo tipeado.
  it.fails("si el alta falla, el modal sigue abierto para reintentar", async () => {
    const user = userEvent.setup();
    movimientosApi.create.mockRejectedValue(new Error("fallo API"));
    render(<Caja />);
    await screen.findByText("Cuota Juan");
    await user.click(screen.getByRole("button", { name: /Ingreso/ }));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByRole("option", { name: "Cuota" });
    await user.selectOptions(within(dlg).getAllByRole("combobox")[0], "1");
    await user.type(dlg.querySelector("[name=descripcion]"), "x");
    await user.type(dlg.querySelector("[name=monto_m]"), "10");
    fireEvent.submit(dlg.querySelector("form"));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "fallo API", "error"));
    expect(screen.queryByRole("dialog")).toBeInTheDocument();
  });
});
