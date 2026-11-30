import { and, asc, count, eq, gt, gte, lte, ne, or } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { EventConfig } from "@config/event";
import type { Db } from "@/db/client";
import { blocks, bookings, companies, slotHolds, staffUsers } from "@/db/schema";
import type { MailProvider } from "@/mail";
import { renderConfirmation } from "@/mail/templates/confirmation";
import { AccountError, type AccountMetadata, type AccountProvider } from "./account-provider";
import { validateBooking, isValidEmail, type BookingInput, type FieldErrors } from "./booking-rules";
import { cancelUrl } from "./cancel-link";
import { formatHour, isoDateInTimeZone } from "./format";
import { slotsForDay } from "./slots";
import { zonedTimeToUtc } from "./time";

/*
 * Servicio de agenda: reglas de negocio sobre la base de datos.
 * Cada escritura va en una transacción: si una regla falla, no queda nada a medias.
 */

export type BookingContext = {
  db: Db;
  cfg: EventConfig;
  mail: MailProvider;
  accounts: AccountProvider;
};

export class BookingError extends Error {
  constructor(
    readonly code: "NOT_FOUND" | "INVALID" | "CONFLICT",
    message: string,
    readonly fields?: FieldErrors,
  ) {
    super(message);
    this.name = "BookingError";
  }
}

export type MeetingRecord = BookingInput & { id: string };
export type BlockRecord = { id: string; date: string; time: string; reason: string };
export type StaffRole = "admin" | "member";

/** Usuario con acceso a la agenda, sin datos de acceso: la contraseña nunca sale del servicio. */
export type StaffUserRecord = {
  id: string;
  name: string;
  /** Correo del usuario; null si se creó sin correo. */
  email: string | null;
  username: string;
  role: StaffRole;
  companyId: string;
  jobTitle: string | null;
  phone: string | null;
  companyName: string | null;
};

/** Datos que cada usuario completa en su perfil. El correo es opcional: vacío lo deja sin correo. */
export type ProfileInput = { name: string; email: string; jobTitle: string; phone: string; companyName: string };

const USERNAME = /^[a-z0-9._-]{3,30}$/;
const MIN_PASSWORD_LENGTH = 8;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

/** Reunión tal como se lista: `mine` indica si la creó quien consulta (la agenda la resalta). */
export type AgendaMeeting = MeetingRecord & { mine: boolean };

/** Horario retenido por alguien que está llenando el formulario; `mine` es true si lo retiene quien consulta. */
export type HoldRecord = { date: string; time: string; mine: boolean };

export type AgendaData = { meetings: AgendaMeeting[]; blocks: BlockRecord[]; holds: HoldRecord[] };

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Fecha y hora (zona del evento) de un instante. */
function toDateTime(date: Date, cfg: EventConfig) {
  return { date: isoDateInTimeZone(date, cfg.timezone), time: formatHour(date, cfg.timezone) };
}

function roomId(cfg: EventConfig): string {
  return cfg.rooms[0].id;
}

function eventRange(cfg: EventConfig): { from: Date; to: Date } {
  const starts = cfg.schedule.days.flatMap((d) => slotsForDay(d.date, cfg).map((s) => s.startsAt));
  return { from: new Date(Math.min(...starts)), to: new Date(Math.max(...starts)) };
}

/** Inicio del bloque para una fecha y hora del evento; falla si no es un bloque válido. */
function slotStart(cfg: EventConfig, date: string, time: string): Date {
  const starts = slotsForDay(date, cfg).map((s) => s.startsAt);
  const ms = zonedTimeToUtc(date, time, cfg.timezone);
  if (!starts.includes(ms)) throw new BookingError("INVALID", "El horario no corresponde a un bloque del evento");
  return new Date(ms);
}

function endOf(cfg: EventConfig, startsAt: Date): Date {
  return new Date(startsAt.getTime() + cfg.schedule.slotMinutes * 60_000);
}

/** Código de error de Postgres por violación de índice único. */
function isUniqueViolation(err: unknown): boolean {
  // Drizzle envuelve el error del driver en "cause": revisamos los dos niveles.
  let current: unknown = err;
  for (let depth = 0; depth < 3 && current; depth++) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Reuniones confirmadas y bloqueos de todo el evento. Los títulos los ven todos los usuarios con sesión.
 * `full` suma los datos personales de quien agendó (nombre y correos), solo para el admin; `viewerId` marca cuáles creó quien consulta.
 */
export async function listAgenda(
  ctx: BookingContext,
  options: { full: boolean; viewerId?: string; viewerToken?: string; now?: Date },
): Promise<AgendaData> {
  const { db, cfg } = ctx;
  const { from, to } = eventRange(cfg);

  const rows = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.status, "confirmed"), gte(bookings.startsAt, from), lte(bookings.startsAt, to)))
    .orderBy(asc(bookings.startsAt));

  const blockRows = await db
    .select()
    .from(blocks)
    .where(and(gte(blocks.startsAt, from), lte(blocks.startsAt, to)))
    .orderBy(asc(blocks.startsAt));

  const holdRows = await db
    .select()
    .from(slotHolds)
    .where(and(gt(slotHolds.expiresAt, options.now ?? new Date()), gte(slotHolds.startsAt, from), lte(slotHolds.startsAt, to)))
    .orderBy(asc(slotHolds.startsAt));

  return {
    holds: holdRows.map((h) => {
      const { date, time } = toDateTime(h.startsAt, cfg);
      return { date, time, mine: options.viewerToken !== undefined && h.token === options.viewerToken };
    }),
    meetings: rows.map((r) => {
      const { date, time } = toDateTime(r.startsAt, cfg);
      const mine = options.viewerId !== undefined && r.createdBy === options.viewerId;
      const base = {
        id: r.id,
        date,
        time,
        title: r.title,
        requesterCompany: r.requesterCompany,
        targetCompanyId: r.targetCompanyId,
        mine,
      };
      return options.full
        ? { ...base, requesterName: r.requesterName, requesterEmail: r.requesterEmail, guestEmail: r.guestEmail ?? undefined }
        : { ...base, requesterName: "", requesterEmail: "", guestEmail: undefined };
    }),
    blocks: blockRows.map((b) => {
      const { date, time } = toDateTime(b.startsAt, cfg);
      return { id: b.id, date, time, reason: b.reason };
    }),
  };
}

const HELD_MESSAGE = "Otra persona está reservando este horario en este momento";

async function assertNoOverlap(
  tx: Tx,
  ctx: BookingContext,
  input: BookingInput,
  startsAt: Date,
  ignoreId?: string,
  holdToken?: string,
) {
  const { cfg } = ctx;
  const notSelf = ignoreId ? ne(bookings.id, ignoreId) : undefined;

  const [block] = await tx.select({ id: blocks.id }).from(blocks).where(eq(blocks.startsAt, startsAt)).limit(1);
  if (block) throw new BookingError("CONFLICT", "Ese horario no está disponible");

  // Un horario retenido por otro dispositivo no se puede tomar hasta que reserve o venza la retención.
  const [hold] = await tx
    .select({ token: slotHolds.token })
    .from(slotHolds)
    .where(and(eq(slotHolds.roomId, roomId(cfg)), eq(slotHolds.startsAt, startsAt), gt(slotHolds.expiresAt, new Date())))
    .limit(1);
  if (hold && hold.token !== holdToken) throw new BookingError("CONFLICT", HELD_MESSAGE);

  const [roomBusy] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.roomId, roomId(cfg)), eq(bookings.startsAt, startsAt), eq(bookings.status, "confirmed"), notSelf))
    .limit(1);
  if (roomBusy) throw new BookingError("CONFLICT", "Ese horario ya está reservado");

  const [companyBusy] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.targetCompanyId, input.targetCompanyId),
        eq(bookings.startsAt, startsAt),
        eq(bookings.status, "confirmed"),
        notSelf,
      ),
    )
    .limit(1);
  if (companyBusy) {
    const name = cfg.companies.find((c) => c.id === input.targetCompanyId)?.name ?? "La empresa";
    throw new BookingError("CONFLICT", `${name} ya tiene una reunión a esa hora`);
  }
}

/** Datos normalizados de una reunión (espacios quitados, correo de la otra persona opcional). */
function normalize(input: BookingInput): BookingInput {
  return {
    ...input,
    title: input.title.trim(),
    requesterName: input.requesterName.trim(),
    requesterCompany: input.requesterCompany.trim(),
    requesterEmail: input.requesterEmail.trim(),
    guestEmail: input.guestEmail?.trim() || undefined,
  };
}

async function sendConfirmations(
  ctx: BookingContext,
  meeting: BookingInput,
  startsAt: Date,
  links: { cancelUrl: string | null; siteUrl: string | undefined },
): Promise<boolean> {
  const { cfg, mail } = ctx;
  const target = cfg.companies.find((c) => c.id === meeting.targetCompanyId);
  const recipients = [meeting.requesterEmail, meeting.guestEmail].filter((e): e is string => Boolean(e?.trim()));
  let sent = true;

  for (const to of recipients) {
    try {
      await mail.send(
        renderConfirmation(
          {
            to,
            title: meeting.title,
            requesterName: meeting.requesterName,
            requesterCompany: meeting.requesterCompany,
            targetName: target?.name ?? "",
            roomName: cfg.rooms[0].name,
            startsAt,
            endsAt: endOf(cfg, startsAt),
            cancelUrl: links.cancelUrl ?? undefined,
            logoUrl: links.siteUrl ? `${links.siteUrl.replace(/\/+$/, "")}${cfg.brand.emailLogo.src}` : undefined,
          },
          cfg,
        ),
      );
    } catch (err) {
      sent = false;
      console.error(`[bookings] no se pudo enviar el correo a ${to}:`, err);
    }
  }
  return sent;
}

/**
 * Crea una reunión confirmada (a nombre de `createdBy`) y envía las confirmaciones (solicitante y, si existe, la otra persona).
 * Con `siteUrl` (el origen del sitio), el correo incluye el enlace para cancelar la reunión y el logo del encabezado.
 * Con `holdToken`, la reserva usa la retención de ese dispositivo y la libera al confirmar.
 */
export async function createMeeting(
  ctx: BookingContext,
  input: BookingInput,
  createdBy: string,
  options: { siteUrl?: string; holdToken?: string } = {},
): Promise<{ meeting: MeetingRecord; mailSent: boolean }> {
  const { db, cfg } = ctx;
  const errors = validateBooking(input, cfg);
  if (Object.keys(errors).length > 0) throw new BookingError("INVALID", "Revisa los datos de la reunión", errors);

  const startsAt = slotStart(cfg, input.date, input.time);
  const values = normalize(input);
  const id = randomUUID();

  try {
    await db.transaction(async (tx) => {
      await assertNoOverlap(tx, ctx, values, startsAt, undefined, options.holdToken);
      if (options.holdToken) await tx.delete(slotHolds).where(eq(slotHolds.token, options.holdToken));
      await tx.insert(bookings).values({
        id,
        roomId: roomId(cfg),
        targetCompanyId: values.targetCompanyId,
        title: values.title,
        requesterName: values.requesterName,
        requesterCompany: values.requesterCompany,
        requesterEmail: values.requesterEmail,
        guestEmail: values.guestEmail ?? null,
        createdBy,
        startsAt,
        endsAt: endOf(cfg, startsAt),
        status: "confirmed",
      });
    });
  } catch (err) {
    if (err instanceof BookingError) throw err;
    if (isUniqueViolation(err)) throw new BookingError("CONFLICT", "Ese horario fue reservado recién por otra persona");
    throw err;
  }

  const cancelLink = options.siteUrl ? cancelUrl(options.siteUrl, id) : null;
  const mailSent = await sendConfirmations(ctx, values, startsAt, { cancelUrl: cancelLink, siteUrl: options.siteUrl });
  return { meeting: { id, ...values }, mailSent };
}

/**
 * Retiene un horario libre para un dispositivo mientras llena el formulario. Mientras dura (`holdSeconds`),
 * nadie más puede tomarlo; si el mismo dispositivo la pide de nuevo, se renueva. Cada dispositivo retiene un
 * solo horario: pedir otro suelta el anterior. Devuelve cuándo vence.
 */
export async function acquireHold(
  ctx: BookingContext,
  input: { date: string; time: string },
  token: string,
  now: Date = new Date(),
): Promise<{ expiresAt: Date }> {
  const { db, cfg } = ctx;
  if (token.length < 16 || token.length > 100) throw new BookingError("INVALID", "Dispositivo no válido");
  const startsAt = slotStart(cfg, input.date, input.time);
  const expiresAt = new Date(now.getTime() + cfg.holdSeconds * 1000);

  try {
    await db.transaction(async (tx) => {
      await tx.delete(slotHolds).where(lte(slotHolds.expiresAt, now));

      const [block] = await tx.select({ id: blocks.id }).from(blocks).where(eq(blocks.startsAt, startsAt)).limit(1);
      if (block) throw new BookingError("CONFLICT", "Ese horario no está disponible");
      const [booked] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.roomId, roomId(cfg)), eq(bookings.startsAt, startsAt), eq(bookings.status, "confirmed")))
        .limit(1);
      if (booked) throw new BookingError("CONFLICT", "Ese horario ya está reservado");

      const [current] = await tx
        .select({ token: slotHolds.token })
        .from(slotHolds)
        .where(and(eq(slotHolds.roomId, roomId(cfg)), eq(slotHolds.startsAt, startsAt)))
        .limit(1);
      if (current && current.token !== token) throw new BookingError("CONFLICT", HELD_MESSAGE);

      // Un horario por dispositivo: se suelta el anterior y se retiene este (o se renueva si ya era este).
      await tx.delete(slotHolds).where(eq(slotHolds.token, token));
      await tx.insert(slotHolds).values({ id: randomUUID(), roomId: roomId(cfg), startsAt, token, expiresAt });
    });
  } catch (err) {
    if (err instanceof BookingError) throw err;
    // Dos dispositivos pidieron el mismo horario a la vez: el índice único deja pasar a uno solo.
    if (isUniqueViolation(err)) throw new BookingError("CONFLICT", HELD_MESSAGE);
    throw err;
  }
  return { expiresAt };
}

/** Suelta el horario que retiene un dispositivo (al cerrar el formulario). No falla si no tenía ninguno. */
export async function releaseHold(ctx: BookingContext, token: string): Promise<void> {
  await ctx.db.delete(slotHolds).where(eq(slotHolds.token, token));
}

/** Resumen de una reunión para la página de cancelación del correo (sin datos personales), o null si no existe. */
export async function getMeetingSummary(
  ctx: BookingContext,
  id: string,
): Promise<{ id: string; status: "confirmed" | "cancelled"; title: string; date: string; time: string; endTime: string; targetName: string; roomName: string; upcoming: boolean } | null> {
  const { db, cfg } = ctx;
  const [row] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
  if (!row) return null;
  const { date, time } = toDateTime(row.startsAt, cfg);
  return {
    id: row.id,
    status: row.status,
    title: row.title,
    date,
    time,
    endTime: formatHour(row.endsAt, cfg.timezone),
    targetName: cfg.companies.find((c) => c.id === row.targetCompanyId)?.name ?? "",
    roomName: cfg.rooms[0].name,
    // Todavía no empieza: solo entonces se puede cancelar desde el correo.
    upcoming: row.startsAt.getTime() > Date.now(),
  };
}

/** Edita una reunión existente (mismas reglas que al crearla). */
export async function updateMeeting(ctx: BookingContext, id: string, input: BookingInput): Promise<MeetingRecord> {
  const { db, cfg } = ctx;
  const errors = validateBooking(input, cfg);
  if (Object.keys(errors).length > 0) throw new BookingError("INVALID", "Revisa los datos de la reunión", errors);

  const startsAt = slotStart(cfg, input.date, input.time);
  const values = normalize(input);

  try {
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.id, id), eq(bookings.status, "confirmed")))
        .limit(1);
      if (!current) throw new BookingError("NOT_FOUND", "La reunión no existe o fue cancelada");

      await assertNoOverlap(tx, ctx, values, startsAt, id);
      await tx
        .update(bookings)
        .set({
          targetCompanyId: values.targetCompanyId,
          title: values.title,
          requesterName: values.requesterName,
          requesterCompany: values.requesterCompany,
          requesterEmail: values.requesterEmail,
          guestEmail: values.guestEmail ?? null,
          startsAt,
          endsAt: endOf(cfg, startsAt),
        })
        .where(eq(bookings.id, id));
    });
  } catch (err) {
    if (err instanceof BookingError) throw err;
    if (isUniqueViolation(err)) throw new BookingError("CONFLICT", "Ese horario fue reservado recién por otra persona");
    throw err;
  }

  return { id, ...values };
}

/** Cancela una reunión: el horario y la empresa quedan libres. */
export async function cancelMeeting(ctx: BookingContext, id: string): Promise<void> {
  const { db } = ctx;
  const updated = await db.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, id)).returning({ id: bookings.id });
  if (updated.length === 0) throw new BookingError("NOT_FOUND", "La reunión no existe");
}

/** Bloquea un horario (publicidad, pantalla ocupada, etc.). */
export async function blockSlot(ctx: BookingContext, input: { date: string; time: string; reason: string }): Promise<BlockRecord> {
  const { db, cfg } = ctx;
  const reason = input.reason.trim();
  if (reason.length < 3) throw new BookingError("INVALID", "Indica el motivo del bloqueo", { title: "Indica el motivo del bloqueo" });
  const startsAt = slotStart(cfg, input.date, input.time);
  const id = randomUUID();

  try {
    await db.transaction(async (tx) => {
      const [meeting] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.roomId, roomId(cfg)), eq(bookings.startsAt, startsAt), eq(bookings.status, "confirmed")))
        .limit(1);
      if (meeting) throw new BookingError("CONFLICT", "Ya hay una reunión en ese horario");
      await tx.insert(blocks).values({ id, roomId: roomId(cfg), startsAt, endsAt: endOf(cfg, startsAt), reason });
    });
  } catch (err) {
    if (err instanceof BookingError) throw err;
    if (isUniqueViolation(err)) throw new BookingError("CONFLICT", "Ese horario ya está bloqueado");
    throw err;
  }
  return { id, date: input.date, time: input.time, reason };
}

export async function unblockSlot(ctx: BookingContext, id: string): Promise<void> {
  const removed = await ctx.db.delete(blocks).where(eq(blocks.id, id)).returning({ id: blocks.id });
  if (removed.length === 0) throw new BookingError("NOT_FOUND", "El bloqueo no existe");
}

const staffColumns = {
  id: staffUsers.id,
  name: staffUsers.name,
  email: staffUsers.email,
  username: staffUsers.username,
  role: staffUsers.role,
  companyId: staffUsers.companyId,
  jobTitle: staffUsers.jobTitle,
  phone: staffUsers.phone,
  companyName: staffUsers.companyName,
};

export async function listStaffUsers(ctx: BookingContext): Promise<StaffUserRecord[]> {
  return ctx.db.select(staffColumns).from(staffUsers).orderBy(asc(staffUsers.name));
}

/**
 * Dirección con la que existe la cuenta de acceso en Supabase Authentication: el correo del usuario o,
 * si no tiene, una interna derivada del usuario (solo sirve para entrar; no recibe correo).
 */
export function accountEmail(cfg: EventConfig, user: { email: string | null; username: string }): string {
  return user.email ?? `${user.username}@${cfg.accountEmailDomain}`;
}

/** Metadatos del perfil que se guardan también en la cuenta de acceso. */
function accountMetadata(user: {
  username: string;
  name: string;
  role: StaffRole;
  companyId: string;
  companyName: string | null;
  jobTitle: string | null;
  phone: string | null;
}): AccountMetadata {
  return {
    username: user.username,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
    companyName: user.companyName,
    jobTitle: user.jobTitle,
    phone: user.phone,
  };
}

/** Error de la cuenta de acceso traducido a un error de la agenda (correo ya usado, o fallo general). */
function fromAccountError(err: unknown, field: "requesterEmail" | "username"): unknown {
  if (err instanceof AccountError && err.code === "EMAIL_TAKEN") {
    return new BookingError("CONFLICT", err.message, { [field]: err.message });
  }
  return err;
}

/**
 * Crea un usuario: primero su cuenta de acceso en Supabase y luego la fila del perfil con el mismo id.
 * Si la fila falla, la cuenta se quita para no dejar accesos huérfanos. Máximo `cfg.maxUsers`.
 */
export async function createStaffUser(
  ctx: BookingContext,
  input: { name: string; email: string; username: string; password: string; companyId: string; role?: StaffRole },
): Promise<StaffUserRecord> {
  const role: StaffRole = input.role ?? "member";
  if (role !== "admin" && role !== "member") throw new BookingError("INVALID", "Rol no válido", { username: "Rol no válido" });
  const { db, cfg, accounts } = ctx;
  const fields: FieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase() || null;
  const username = input.username.trim().toLowerCase();
  if (name.length < 2) fields.requesterName = "Escribe el nombre";
  if (email && !isValidEmail(email)) fields.requesterEmail = "Correo no válido";
  if (!USERNAME.test(username)) fields.username = "Usa de 3 a 30 letras minúsculas, números, punto, guion o guion bajo";
  if (input.password.length < MIN_PASSWORD_LENGTH) fields.password = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`;
  if (!cfg.companies.some((c) => c.id === input.companyId)) fields.targetCompanyId = "Elige una empresa";
  if (Object.keys(fields).length > 0) throw new BookingError("INVALID", "Revisa los datos del usuario", fields);

  const [{ total }] = await db.select({ total: count() }).from(staffUsers);
  if (total >= cfg.maxUsers) {
    throw new BookingError("INVALID", `Ya hay ${cfg.maxUsers} usuarios creados`, {
      requesterName: `Ya hay ${cfg.maxUsers} usuarios creados`,
    });
  }
  const [taken] = await db
    .select({ id: staffUsers.id })
    .from(staffUsers)
    .where(email ? or(eq(staffUsers.email, email), eq(staffUsers.username, username)) : eq(staffUsers.username, username))
    .limit(1);
  if (taken) {
    const message = "Ya existe un usuario con ese correo o nombre de usuario";
    throw new BookingError("CONFLICT", message, { username: message, requesterEmail: message });
  }

  const profile = { name, email, username, role, companyId: input.companyId, companyName: null, jobTitle: null, phone: null };
  let id: string;
  try {
    id = await accounts.create({ email: accountEmail(cfg, profile), password: input.password, metadata: accountMetadata(profile) });
  } catch (err) {
    throw fromAccountError(err, "requesterEmail");
  }

  try {
    await db.insert(staffUsers).values({ id, name, email, username, role, companyId: input.companyId });
  } catch (err) {
    await accounts.remove(id).catch(() => undefined);
    if (isUniqueViolation(err)) {
      const message = "Ya existe un usuario con ese correo o nombre de usuario";
      throw new BookingError("CONFLICT", message, { username: message, requesterEmail: message });
    }
    throw err;
  }
  return { id, ...profile };
}

/** Perfil de un usuario con sesión. */
export async function getProfile(ctx: BookingContext, id: string): Promise<StaffUserRecord> {
  const [row] = await ctx.db.select(staffColumns).from(staffUsers).where(eq(staffUsers.id, id)).limit(1);
  if (!row) throw new BookingError("NOT_FOUND", "El usuario no existe");
  return row;
}

/** Actualiza el perfil propio: primero la cuenta de acceso y luego la fila; si la fila falla, la cuenta vuelve a su estado. */
export async function updateProfile(ctx: BookingContext, id: string, input: ProfileInput): Promise<StaffUserRecord> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase() || null;
  const jobTitle = input.jobTitle.trim();
  const phone = input.phone.trim();
  const companyName = input.companyName.trim();
  const fields: FieldErrors = {};
  if (name.length < 2) fields.requesterName = "Escribe tu nombre";
  if (email && !isValidEmail(email)) fields.requesterEmail = "Correo no válido";
  if (jobTitle.length > 80) fields.jobTitle = "Máximo 80 caracteres";
  if (phone && !PHONE.test(phone)) fields.phone = "Teléfono no válido, por ejemplo +56 9 1234 5678";
  if (companyName.length > 120) fields.companyName = "Máximo 120 caracteres";
  if (Object.keys(fields).length > 0) throw new BookingError("INVALID", "Revisa los datos del perfil", fields);

  const current = await getProfile(ctx, id);
  if (email && email !== current.email) {
    const [taken] = await ctx.db.select({ id: staffUsers.id }).from(staffUsers).where(eq(staffUsers.email, email)).limit(1);
    if (taken) throw new BookingError("CONFLICT", "Ese correo ya está en uso", { requesterEmail: "Ese correo ya está en uso" });
  }

  const updated = { ...current, name, email, jobTitle: jobTitle || null, phone: phone || null, companyName: companyName || null };
  try {
    await ctx.accounts.update(id, { email: accountEmail(ctx.cfg, updated), metadata: accountMetadata(updated) });
  } catch (err) {
    throw fromAccountError(err, "requesterEmail");
  }

  try {
    const [row] = await ctx.db
      .update(staffUsers)
      .set({ name, email, jobTitle: updated.jobTitle, phone: updated.phone, companyName: updated.companyName })
      .where(eq(staffUsers.id, id))
      .returning(staffColumns);
    if (!row) throw new BookingError("NOT_FOUND", "El usuario no existe");
    return row;
  } catch (err) {
    await ctx.accounts.update(id, { email: accountEmail(ctx.cfg, current), metadata: accountMetadata(current) }).catch(() => undefined);
    if (err instanceof BookingError) throw err;
    if (isUniqueViolation(err)) throw new BookingError("CONFLICT", "Ese correo ya está en uso", { requesterEmail: "Ese correo ya está en uso" });
    throw err;
  }
}

/** Comprueba usuario y contraseña contra la cuenta de acceso. Devuelve el perfil si coincide, o null. */
export async function authenticateStaff(ctx: BookingContext, username: string, password: string): Promise<StaffUserRecord | null> {
  const [row] = await ctx.db
    .select({ ...staffColumns, email: staffUsers.email })
    .from(staffUsers)
    .where(eq(staffUsers.username, username.trim().toLowerCase()))
    .limit(1);
  if (!row) {
    console.error(`[login] No existe el usuario "${username.trim().toLowerCase()}" en la tabla staff_users de esta base.`);
    return null;
  }
  return (await ctx.accounts.signIn(accountEmail(ctx.cfg, row), password)) ? row : null;
}

/** Quita un usuario. Quien administra no puede quitarse a sí mismo ni dejar el panel sin administradores. */
export async function deleteStaffUser(ctx: BookingContext, id: string, actorId: string): Promise<void> {
  if (id === actorId) throw new BookingError("INVALID", "No puedes quitar tu propio usuario");
  await ctx.db.transaction(async (tx) => {
    const [target] = await tx.select({ role: staffUsers.role }).from(staffUsers).where(eq(staffUsers.id, id)).limit(1);
    if (!target) throw new BookingError("NOT_FOUND", "El usuario no existe");
    if (target.role === "admin") {
      const admins = await tx.select({ id: staffUsers.id }).from(staffUsers).where(eq(staffUsers.role, "admin"));
      if (admins.length <= 1) throw new BookingError("INVALID", "Debe quedar al menos un administrador");
    }
    await ctx.accounts.remove(id);
    await tx.delete(staffUsers).where(eq(staffUsers.id, id));
  });
}

/** Nombres de empresas por id (para listados). */
export async function companyNames(ctx: BookingContext): Promise<Map<string, string>> {
  const rows = await ctx.db.select({ id: companies.id, name: companies.name }).from(companies);
  return new Map(rows.map((c) => [c.id, c.name]));
}
