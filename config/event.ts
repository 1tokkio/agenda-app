/**
 * Configuración central del evento activo.
 *
 * Cada evento tiene su archivo en config/events/ (fechas, horarios por día, empresas, lugar, colores, logos).
 * El evento se elige con la variable de entorno NEXT_PUBLIC_EVENT al compilar y al ejecutar:
 * sin ella se usa "finlandia". Para un evento nuevo: crea su archivo, agrégalo a `events` y ponle un nombre aquí.
 */
import { exponaval } from "./events/exponaval";
import { finlandia } from "./events/finlandia";
import type { EventConfig } from "./types";

export type { Brand, Company, EventConfig, Landing, Room, ScheduleDay, Theme } from "./types";

const events: Record<string, EventConfig> = { finlandia, exponaval };

const eventId = process.env.NEXT_PUBLIC_EVENT || "finlandia";
if (!(eventId in events)) {
  throw new Error(`NEXT_PUBLIC_EVENT="${eventId}" no existe. Usa uno de: ${Object.keys(events).join(", ")}.`);
}

export const eventConfig: EventConfig = events[eventId];

/** Todos los eventos, para validarlos en las pruebas. */
export const allEvents = events;
