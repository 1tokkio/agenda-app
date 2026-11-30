/**
 * Tipos de la configuración de un evento. Cada evento vive en config/events/<id>.ts
 * y config/event.ts elige cuál se usa.
 */

export type Company = {
  id: string;
  name: string;
  color: string; // color de marca de la empresa (hex)
  logoUrl?: string;
};

export type Room = {
  id: string;
  name: string;
  capacity: number;
};

export type ScheduleDay = {
  date: string; // YYYY-MM-DD, en la zona horaria del evento
  start: string; // HH:mm, inicio de la jornada
  end: string; // HH:mm, fin de la jornada
};

export type Theme = {
  colors: {
    primary: string;
    /** Color de acento opcional (p. ej. el naranja de un logo): franja de la página de inicio y filete del correo. */
    accent?: string;
    secondary: string;
    background: string;
    surface: string;
    text: string;
    textMuted: string;
    success: string;
    danger: string;
  };
  fonts: {
    body: string;
    heading: string;
  };
  radius: string; // radio de esquinas de botones y tarjetas
};

/** Identidad visual del evento: paleta de la interfaz y logo del correo de confirmación. */
export type Brand = {
  /** Clase CSS de la paleta, junto a "untitled" (definida en src/styles/untitled-theme.css). */
  theme: string;
  /** Logo del encabezado del correo: PNG dentro de public/ (ruta desde la raíz del sitio) y su tamaño en el correo. */
  emailLogo: { src: string; alt: string; width: number; height: number; onWhite: boolean };
};

/** Página de inicio, antes del ingreso. En `description`, {minutes} y {days} se reemplazan por los valores del evento. */
export type Landing = {
  headline: string;
  description: string;
  access: string;
  visual: { kind: "flag" } | { kind: "logos"; logos: { src: string; alt: string; width: number; height: number }[] };
};

export type EventConfig = {
  name: string; // nombre de la app, p. ej. "AgendaFinlandia"
  subtitle: string; // línea pequeña bajo el nombre, p. ej. "EXPOCORMA 2026"
  logoText: string; // iniciales del logo (2 letras)
  timezone: string; // IANA, p. ej. "America/Santiago"
  dates: { start: string; end: string }; // YYYY-MM-DD
  schedule: {
    slotMinutes: number; // duración por defecto de cada bloque
    days: ScheduleDay[];
  };
  rooms: Room[];
  companies: Company[];
  maxUsers: number; // máximo de usuarios del personal
  accountEmailDomain: string; // dominio de la dirección interna de las cuentas creadas sin correo
  holdSeconds: number; // segundos que un horario queda retenido mientras se llena el formulario de reserva
  idleResetSeconds: number; // reinicio del tótem por inactividad
  brand: Brand;
  landing: Landing;
  theme: Theme;
};

