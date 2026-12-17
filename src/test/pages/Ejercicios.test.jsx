import { vi, describe, it, expect, beforeEach } from "vitest";

vi.hoisted(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(() => Promise.resolve({ isConfirmed: true })) },
}));
vi.mock("../../services/api", () => ({
  ejerciciosApi: { getAll: vi.fn(), create: vi.fn(), update: vi.fn(), toggleActivo: vi.fn(), remove: vi.fn() },
  categoriasEjercicioApi: { getAll: vi.fn(), create: vi.fn(), remove: vi.fn() },
}));

import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom"; // la página usa useNavigate desde 3db8c6e
import Swal from "sweetalert2";
import { ejerciciosApi, categoriasEjercicioApi } from "../../services/api";
import Ejercicios from "../../pages/admin/Ejercicios";

const EJ = [
  { id_ejercicio: 1, nombre_e: "Press banca", id_categoria: 10, categoria_e: "Pecho", activo_e: true },
  { id_ejercicio: 2, nombre_e: "Sentadilla", id_categoria: 11, categoria_e: "Piernas", activo_e: true },
  { id_ejercicio: 3, nombre_e: "Aperturas", id_categoria: 10, categoria_e: "Pecho", activo_e: false },
];
const CAT = [
  { id_categoria: 10, nombre_categoria: "Pecho" },
  { id_categoria: 11, nombre_categoria: "Piernas" },
];

beforeEach(() => {
  vi.clearAllMocks();
  Swal.fire.mockImplementation(() => Promise.resolve({ isConfirmed: true }));
  ejerciciosApi.getAll.mockResolvedValue(EJ);
  categoriasEjercicioApi.getAll.mockResolvedValue(CAT);
});

describe("Ejercicios", () => {
  it("muestra cargando y luego la lista con estados", async () => {
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
    expect(await screen.findByText("Press banca")).toBeInTheDocument();
    expect(screen.getByText("Inactivo")).toBeInTheDocument();
    expect(screen.getAllByText("Activo")).toHaveLength(2);
  });

  it("muestra mensaje vacio si no hay ejercicios", async () => {
    ejerciciosApi.getAll.mockResolvedValue([]);
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    expect(await screen.findByText("No hay ejercicios para mostrar")).toBeInTheDocument();
  });

  it("si falla la carga avisa con Swal y deja de cargar", async () => {
    ejerciciosApi.getAll.mockRejectedValue(new Error("boom"));
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "boom", "error"));
    expect(screen.queryByText("Cargando...")).not.toBeInTheDocument();
  });

  it("filtra por nombre o categoria", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.type(screen.getByPlaceholderText("Nombre o categoría"), "pierna");
    expect(screen.queryByText("Press banca")).not.toBeInTheDocument();
    expect(screen.getByText("Sentadilla")).toBeInTheDocument();
  });

  it("valida nombre y categoria obligatorios", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getByRole("button", { name: /Nuevo ejercicio/ }));
    const dlg = screen.getByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    expect(Swal.fire).toHaveBeenCalledWith("Error", "El nombre y la categoría son obligatorios", "warning");
    expect(ejerciciosApi.create).not.toHaveBeenCalled();
  });

  it("crea ejercicio con categoria existente (id_categoria numerico, nombre trim)", async () => {
    const user = userEvent.setup();
    ejerciciosApi.create.mockResolvedValue({});
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getByRole("button", { name: /Nuevo ejercicio/ }));
    const dlg = screen.getByRole("dialog");
    await user.selectOptions(within(dlg).getByRole("combobox"), "11");
    await user.type(within(dlg).getByRole("textbox"), "  Prensa  ");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(ejerciciosApi.create).toHaveBeenCalledWith({ nombre: "Prensa", id_categoria: 11 }));
    expect(categoriasEjercicioApi.create).not.toHaveBeenCalled();
    await waitFor(() => expect(ejerciciosApi.getAll).toHaveBeenCalledTimes(2));
  });

  it("crea categoria nueva primero y usa su id para el ejercicio", async () => {
    const user = userEvent.setup();
    categoriasEjercicioApi.create.mockResolvedValue({ id_categoria: 99, nombre_categoria: "Core" });
    ejerciciosApi.create.mockResolvedValue({});
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getByRole("button", { name: /Nuevo ejercicio/ }));
    const dlg = screen.getByRole("dialog");
    await user.selectOptions(within(dlg).getByRole("combobox"), "__nueva__");
    await user.type(within(dlg).getByPlaceholderText("Nombre de la nueva categoría"), "Core");
    await user.type(within(dlg).getAllByRole("textbox")[1], "Plancha");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(categoriasEjercicioApi.create).toHaveBeenCalledWith("Core"));
    expect(ejerciciosApi.create).toHaveBeenCalledWith({ nombre: "Plancha", id_categoria: 99 });
  });

  it("edita usando update con el id del ejercicio", async () => {
    const user = userEvent.setup();
    ejerciciosApi.update.mockResolvedValue({});
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getAllByTitle("Editar")[0]);
    const dlg = screen.getByRole("dialog");
    expect(within(dlg).getByRole("textbox")).toHaveValue("Press banca");
    await user.clear(within(dlg).getByRole("textbox"));
    await user.type(within(dlg).getByRole("textbox"), "Press inclinado");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(ejerciciosApi.update).toHaveBeenCalledWith(1, { nombre: "Press inclinado", id_categoria: 10 }),
    );
  });

  it("muestra error si el guardado falla y deja el modal abierto", async () => {
    const user = userEvent.setup();
    ejerciciosApi.create.mockRejectedValue(new Error("falló"));
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getByRole("button", { name: /Nuevo ejercicio/ }));
    const dlg = screen.getByRole("dialog");
    await user.selectOptions(within(dlg).getByRole("combobox"), "10");
    await user.type(within(dlg).getByRole("textbox"), "X");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Error", "falló", "error"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("eliminar: confirma, llama remove y muestra 'Desactivado' si la API desactivó", async () => {
    const user = userEvent.setup();
    ejerciciosApi.remove.mockResolvedValue({ desactivado: true, message: "se desactivó" });
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getAllByTitle("Eliminar")[0]);
    await waitFor(() => expect(ejerciciosApi.remove).toHaveBeenCalledWith(1));
    await waitFor(() => expect(Swal.fire).toHaveBeenCalledWith("Desactivado", "se desactivó", "info"));
  });

  it("eliminar cancelado no llama a la API", async () => {
    const user = userEvent.setup();
    Swal.fire.mockImplementation(() => Promise.resolve({ isConfirmed: false }));
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getAllByTitle("Eliminar")[0]);
    await new Promise((r) => setTimeout(r, 0));
    expect(ejerciciosApi.remove).not.toHaveBeenCalled();
  });

  it("los inactivos muestran Reactivar (toggleActivo true) y no Eliminar", async () => {
    const user = userEvent.setup();
    ejerciciosApi.toggleActivo.mockResolvedValue({ activo_e: true });
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Aperturas");
    expect(screen.getAllByTitle("Eliminar")).toHaveLength(2);
    await user.click(screen.getByTitle("Reactivar"));
    await waitFor(() => expect(ejerciciosApi.toggleActivo).toHaveBeenCalledWith(3, true));
  });

  it("eliminar categoria desde el modal llama remove con id y recarga", async () => {
    const user = userEvent.setup();
    categoriasEjercicioApi.remove.mockResolvedValue({ message: "ok" });
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getAllByTitle("Editar")[1]);
    await user.click(within(screen.getByRole("dialog")).getByTitle("Eliminar esta categoría"));
    await waitFor(() => expect(categoriasEjercicioApi.remove).toHaveBeenCalledWith(11));
    await waitFor(() => expect(ejerciciosApi.getAll).toHaveBeenCalledTimes(2));
  });

  // BUG documentado: si la categoria nueva se crea y luego falla el alta del
  // ejercicio, reintentar crea de nuevo la categoria (409 duplicada en la API).
  it.fails("no reintenta crear la categoria nueva si ya se creó antes de fallar el ejercicio", async () => {
    const user = userEvent.setup();
    categoriasEjercicioApi.create.mockResolvedValue({ id_categoria: 99 });
    ejerciciosApi.create.mockRejectedValueOnce(new Error("falló")).mockResolvedValue({});
    render(<MemoryRouter><Ejercicios /></MemoryRouter>);
    await screen.findByText("Press banca");
    await user.click(screen.getByRole("button", { name: /Nuevo ejercicio/ }));
    const dlg = screen.getByRole("dialog");
    await user.selectOptions(within(dlg).getByRole("combobox"), "__nueva__");
    await user.type(within(dlg).getByPlaceholderText("Nombre de la nueva categoría"), "Core");
    await user.type(within(dlg).getAllByRole("textbox")[1], "Plancha");
    await user.click(within(dlg).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(ejerciciosApi.create).toHaveBeenCalledTimes(1));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(ejerciciosApi.create).toHaveBeenCalledTimes(2));
    expect(categoriasEjercicioApi.create).toHaveBeenCalledTimes(1);
  });
});
