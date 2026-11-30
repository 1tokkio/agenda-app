import type { EventConfig } from "../types";

/** Evento: EXPONAVAL 2026 · stand N-642 de Wärtsilä, Espacio Riesco (1 al 3 de diciembre de 2026). Colores: los del logo de Wärtsilä. */
export const exponaval: EventConfig = {
  name: "Agenda Wärtsilä",
  subtitle: "EXPONAVAL 2026",
  logoText: "W",
  timezone: "America/Santiago",
  dates: { start: "2026-12-01", end: "2026-12-03" },

  schedule: {
    slotMinutes: 30, // cada reunión dura 30 minutos (un bloque)
    // El horario cambia según el día: las filas fuera de horario se ven cerradas en el calendario.
    days: [
      { date: "2026-12-01", start: "10:00", end: "17:00" }, // martes
      { date: "2026-12-02", start: "09:00", end: "17:00" }, // miércoles
      { date: "2026-12-03", start: "09:00", end: "15:00" }, // jueves
    ],
  },

  // Un solo lugar de reuniones: el stand.
  rooms: [{ id: "stand-n642", name: "Espacio Riesco · Stand N-642", capacity: 1 }],

  // Una sola empresa: el formulario no pregunta con cuál se agenda.
  companies: [{ id: "wartsila", name: "Wärtsilä", color: "#0979b8" }],

  maxUsers: 30,

  holdSeconds: 180, // 3 minutos para completar la reserva; después el horario vuelve a quedar libre
  accountEmailDomain: "usuarios.agendareunion.cl", // usuario@este-dominio, solo para entrar; no recibe correo
  idleResetSeconds: 30,

  brand: {
    theme: "exponaval", // paleta de la interfaz (src/styles/untitled-theme.css)
    emailLogo: { src: "/exponaval/logo-correo.png", alt: "Wärtsilä", width: 84, height: 51, onWhite: true },
  },

  landing: {
    headline: "Agenda de reuniones Wärtsilä",
    description: "Reserva reuniones de {minutes} minutos en el stand N-642 de Espacio Riesco durante los {days} días de feria.",
    access: "Acceso para el equipo de ventas",
    visual: {
      kind: "logos",
      logos: [
        { src: "/exponaval/expo-naval.png", alt: "Expo Naval", width: 790, height: 214 },
        { src: "/exponaval/wartsila.png", alt: "Wärtsilä", width: 900, height: 549 },
      ],
    },
  },

  theme: {
    colors: {
      primary: "#0979b8", // azul del logo de Wärtsilä
      accent: "#f47920", // naranja del logo de Wärtsilä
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
