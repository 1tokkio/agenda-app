import { config } from "@/lib/config";
import { allSlotTimes, slotTimesForDay } from "@/lib/slots";

/*
 * Datos de la agenda para la interfaz. Todo sale de la configuración del evento (config/events/): días, horarios, empresas
 * y máximo de usuarios. Las reuniones y bloqueos llegan desde la API.
 */

export const TIME_ZONE = config.timezone;

/** Los días del evento (YYYY-MM-DD). */
export const DAYS: string[] = config.schedule.days.map((d) => d.date);

/** Filas de la grilla: las horas de inicio de todos los días (si los horarios difieren, el más amplio). */
export const SLOT_TIMES: string[] = allSlotTimes(config);

const TIMES_BY_DAY = new Map<string, string[]>(DAYS.map((date) => [date, slotTimesForDay(date, config)]));

/** Horas de inicio de los bloques de un día, según su propio horario. */
export const slotTimesOf = (date: string): string[] => TIMES_BY_DAY.get(date) ?? [];

/** Cuántos bloques tiene un día. */
export const slotCount = (date: string): number => slotTimesOf(date).length;

/** Si ese día tiene un bloque que empieza a esa hora (fuera del horario del día, la celda se ve cerrada). */
export const isOpenSlot = (date: string, time: string): boolean => slotTimesOf(date).includes(time);

/** Lugar de las reuniones (el mismo nombre que lleva el correo de confirmación). */
export const ROOM_NAME = config.rooms[0].name;

/** Duración de cada reunión (un bloque), en minutos. */
export const SLOT_MINUTES = config.schedule.slotMinutes;

export const MAX_USERS = config.maxUsers;
export const COMPANIES = config.companies;

export const companyById = (id: string) => COMPANIES.find((c) => c.id === id);

/** Reunión tal como la muestra la interfaz. En la vista pública los datos personales vienen vacíos. */
export type Meeting = {
  id: string;
  date: string;
  time: string;
  title: string;
  requesterName: string;
  requesterCompany: string;
  targetCompanyId: string;
  requesterEmail: string;
  guestEmail?: string;
  /** Lo creó quien consulta (la agenda la resalta). */
  mine?: boolean;
};

export type Block = {
  id: string;
  date: string;
  time: string;
  reason: string;
};

export type StaffUser = {
  id: string;
  name: string;
  /** null si el usuario se creó sin correo. */
  email: string | null;
  username: string;
  role: "admin" | "member";
  companyId: string;
};
