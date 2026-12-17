import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("../../services/api", () => ({
  publicoApi: { estadoInscripcion: vi.fn(), inscribir: vi.fn() },
}));

import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { publicoApi } from "../../services/api";
import InscripcionPublica from "../../pages/InscripcionPublica";

const renderAt = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes><Route path="/inscripcion" element={<InscripcionPublica />} /></Routes>
    </MemoryRouter>,
  );

const field = (name) => document.querySelector(`[name=${name}]`);
const set = (name, value) => fireEvent.change(field(name), { target: { value } });
const enviar = () => fireEvent.submit(document.querySelector("form"));

const completar = () => {
  set("apellidoNombre", "Pérez Juancito");
  set("dni", "55.123.456");
  set("fechaNacimiento", "2021-03-04");
  set("tutorNombre", "Pérez María");
  set("tutorDni", "30111222");
  set("tutorParentesco", "Madre");
  set("telefono", "381 555-1234");
  fireEvent.click(field("declaracion"));
};

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("InscripcionPublica", () => {
  it("sin token muestra link inválido y no consulta la API", async () => {
    renderAt("/inscripcion");
    expect(await screen.findByText(/no es válido/)).toBeInTheDocument();
    expect(publicoApi.estadoInscripcion).not.toHaveBeenCalled();
  });

  it("token rechazado por la API muestra el mensaje del server", async () => {
    publicoApi.estadoInscripcion.mockRejectedValue(new Error("La inscripción por este link ya cerró."));
    renderAt("/inscripcion?t=viejo");
    expect(await screen.findByText(/ya cerró/)).toBeInTheDocument();
    expect(document.querySelector("form")).toBeNull();
  });

  it("valida obligatorios sin enviar", async () => {
    publicoApi.estadoInscripcion.mockResolvedValue({ abierta: true });
    renderAt("/inscripcion?t=abc");
    await waitFor(() => expect(document.querySelector("form")).not.toBeNull());
    enviar();
    expect(await screen.findByText("Tenés que aceptar la declaración para enviar")).toBeInTheDocument();
    expect(field("dni")).toHaveClass("is-invalid");
    expect(publicoApi.inscribir).not.toHaveBeenCalled();
  });

  it("envía datos limpios (DNI/teléfono solo dígitos) con token y ficha médica", async () => {
    publicoApi.estadoInscripcion.mockResolvedValue({ abierta: true });
    publicoApi.inscribir.mockResolvedValue({ ok: true, nombre_apellido: "Pérez Juancito" });
    renderAt("/inscripcion?t=abc");
    await waitFor(() => expect(document.querySelector("form")).not.toBeNull());
    completar();
    fireEvent.click(field("alergico"));
    set("alergicoDetalle", "Polen");
    enviar();
    await waitFor(() => expect(publicoApi.inscribir).toHaveBeenCalled());
    const body = publicoApi.inscribir.mock.calls[0][0];
    expect(body).toMatchObject({
      token: "abc", dni: 55123456, nombre_apellido: "Pérez Juancito", fecha_nac: "2021-03-04",
      telefono: "3815551234", tutor_nombre: "Pérez María", tutor_dni: 30111222, tutor_parentesco: "Madre",
      declaracion: true,
    });
    expect(body.ficha_medica).toMatchObject({ alergico: true, alergicoDetalle: "Polen" });
    expect(await screen.findByText(/Pérez Juancito quedó registrado/)).toBeInTheDocument();
  });

  it("inscribir otro hijo/a conserva los datos del adulto y limpia los del chico/a", async () => {
    publicoApi.estadoInscripcion.mockResolvedValue({ abierta: true });
    publicoApi.inscribir.mockResolvedValue({ ok: true, nombre_apellido: "Pérez Juancito" });
    renderAt("/inscripcion?t=abc");
    await waitFor(() => expect(document.querySelector("form")).not.toBeNull());
    completar();
    enviar();
    fireEvent.click(await screen.findByText(/Inscribir a otro hijo/));
    expect(field("apellidoNombre")).toHaveValue("");
    expect(field("dni")).toHaveValue("");
    expect(field("tutorNombre")).toHaveValue("Pérez María");
    expect(field("telefono")).toHaveValue("381 555-1234");
    expect(field("declaracion")).not.toBeChecked();
  });

  it("muestra el error del server (ej. DNI ya registrado) sin perder lo cargado", async () => {
    publicoApi.estadoInscripcion.mockResolvedValue({ abierta: true });
    publicoApi.inscribir.mockRejectedValue(new Error("Ya hay una persona registrada con ese DNI."));
    renderAt("/inscripcion?t=abc");
    await waitFor(() => expect(document.querySelector("form")).not.toBeNull());
    completar();
    enviar();
    expect(await screen.findByText(/Ya hay una persona registrada/)).toBeInTheDocument();
    expect(field("apellidoNombre")).toHaveValue("Pérez Juancito");
  });
});
