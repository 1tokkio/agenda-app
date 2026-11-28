import type { EventConfig } from "../types";

/** Evento: EXPOCORMA 2026 · stand de Finlandia (18 al 20 de noviembre de 2026). */
export const finlandia: EventConfig = {
  name: "AgendaFinlandia",
  subtitle: "EXPOCORMA 2026",
  logoText: "AF",
  timezone: "America/Santiago",
  dates: { start: "2026-11-18", end: "2026-11-20" },

  schedule: {
    slotMinutes: 45, // cada reunión dura 45 minutos (un bloque)
    days: [
      { date: "2026-11-18", start: "09:45", end: "18:45" },
      { date: "2026-11-19", start: "09:45", end: "18:45" },
      { date: "2026-11-20", start: "09:45", end: "18:45" },
    ],
  },

  // Un solo lugar de reuniones.
  rooms: [{ id: "sala-unica", name: "FINLANDIA STAND 2-C06", capacity: 1 }],

  companies: [
    { id: "empresa-a", name: "ABB", color: "#1d4ed8" },
    { id: "empresa-b", name: "PALONOT", color: "#047857" },
    { id: "empresa-c", name: "TKM", color: "#b45309" },
    { id: "empresa-d", name: "TEKNOSAVO", color: "#7c3aed" },
    { id: "empresa-e", name: "PONSSE", color: "#be185d" },
    { id: "empresa-g", name: "VALMET", color: "#4d7c0f" },
    { id: "empresa-f", name: "EMBAJADA FINLANDIA", color: "#0e7490" }, // siempre al final de la lista
  ],

  maxUsers: 30, // usuarios del personal de las empresas

  holdSeconds: 180, // 3 minutos para completar la reserva; después el horario vuelve a quedar libre
  accountEmailDomain: "usuarios.agendafinlandia.cl", // usuario@este-dominio, solo para entrar; no recibe correo
  idleResetSeconds: 30,

  brand: {
    theme: "finland", // paleta de la interfaz (src/styles/untitled-theme.css)
    emailLogo: { src: "/logo-correo.png", alt: "Finlandia", width: 44, height: 29, onWhite: false },
  },

  landing: {
    headline: "Agenda de reuniones del stand de Finlandia",
    description: "Reserva reuniones de {minutes} minutos con las empresas del stand durante los tres días del evento.",
    access: "Acceso para el equipo del stand",
    visual: { kind: "flag" },
  },

  theme: {
    colors: {
      primary: "#003580", // azul de la bandera de Finlandia
      secondary: "#0f172a",
      background: "#ffffff",
      surface: "#ffffff",
      text: "#0f172a",
      textMuted: "#64748b",
      success: "#15803d",
      danger: "#b91c1c",
    },
    fonts: {
      body: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      heading: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    },
    radius: "1rem",
  },
};
