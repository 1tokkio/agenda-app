import { config } from "@/lib/config";
import { DAYS, SLOT_MINUTES, TIME_ZONE } from "./data";

/** "miércoles 18 de noviembre". */
export function formatDayLabel(date: string): string {
  return new Intl.DateTimeFormat("es", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${date}T12:00:00`));
}

/** "mié, 18 nov". */
export function formatDayShort(date: string): string {
  return new Intl.DateTimeFormat("es", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T12:00:00`));
}

/** Hora de término: cada reunión dura un bloque (SLOT_MINUTES). */
export function endTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + SLOT_MINUTES;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const dayOfMonth = (date: string) => Number(date.slice(8, 10));

function partOf(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es", { timeZone: TIME_ZONE, ...options }).format(new Date(`${date}T12:00:00`)).replace(".", "");
}

/** "dic": mes abreviado de una fecha. */
export function monthShort(date: string): string {
  return partOf(date, { month: "short" });
}

/** "1 – 3 de diciembre, 2026"; si cruza de mes, "30 de noviembre – 6 de diciembre, 2026". */
export function formatDateRange(first: string, last: string): string {
  const month = (d: string) => partOf(d, { month: "long" });
  const year = partOf(last, { year: "numeric" });
  return month(first) === month(last)
    ? `${dayOfMonth(first)} – ${dayOfMonth(last)} de ${month(last)}, ${year}`
    : `${dayOfMonth(first)} de ${month(first)} – ${dayOfMonth(last)} de ${month(last)}, ${year}`;
}

/** "1 – 3 dic"; si cruza de mes, "30 nov – 6 dic". */
export function formatDateRangeShort(first: string, last: string): string {
  return monthShort(first) === monthShort(last)
    ? `${dayOfMonth(first)} – ${dayOfMonth(last)} ${monthShort(last)}`
    : `${dayOfMonth(first)} ${monthShort(first)} – ${dayOfMonth(last)} ${monthShort(last)}`;
}

/** Fechas del evento, p. ej. "1 – 3 de diciembre, 2026". */
export const EVENT_DATES = formatDateRange(DAYS[0], DAYS[DAYS.length - 1]);

/**
 * Horario del evento: "09:45 – 18:45" si todos los días abren igual; si no, el tramo más amplio
 * (de la hora más temprana de apertura a la más tardía de cierre).
 */
export function eventHoursLabel(): string {
  const days = config.schedule.days;
  const start = days.map((d) => d.start).sort()[0];
  const end = days.map((d) => d.end).sort().reverse()[0];
  return `${start} – ${end}`;
}

/** Horario de cada día para mostrar en la página de inicio: un solo renglón si es igual todos los días. */
export function hoursByDay(): { label: string; hours: string }[] {
  const days = config.schedule.days;
  const hours = (d: { start: string; end: string }) => `${d.start} – ${d.end}`;
  if (days.every((d) => hours(d) === hours(days[0]))) return [{ label: "", hours: hours(days[0]) }];
  return days.map((d) => ({ label: partOf(d.date, { weekday: "short", day: "numeric" }).replace(/^./, (c) => c.toUpperCase()), hours: hours(d) }));
}
