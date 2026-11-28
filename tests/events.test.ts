import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { allEvents } from "../config/event";
import { exponaval } from "../config/events/exponaval";
import { finlandia } from "../config/events/finlandia";
import { formatDateRange, formatDateRangeShort, hoursByDay, monthShort } from "../src/agenda/logic";
import { buildSchemaSql } from "../src/db/export-sql";
import { seedReference } from "../src/db/seed";
import { bookings } from "../src/db/schema";
import { BookingError, acquireHold, createMeeting, createStaffUser, listAgenda } from "../src/lib/bookings";
import { validateConfig } from "../src/lib/config";
import { allSlotTimes, slotTimesForDay } from "../src/lib/slots";
import type { BookingInput } from "../src/lib/booking-rules";
import { createTestContext } from "./helpers";

/*
 * Varios eventos con el mismo código: cada uno tiene su configuración (config/events/) y se elige con NEXT_PUBLIC_EVENT.
 * Estas pruebas usan la configuración de Exponaval directamente, sin cambiar el evento activo de las demás pruebas.
 */

describe("configuración de los eventos", () => {
  it("todos los eventos tienen una configuración válida", () => {
    for (const [id, cfg] of Object.entries(allEvents)) {
      expect(() => validateConfig(cfg), `evento ${id}`).not.toThrow();
    }
  });

  it("una configuración con un campo mal escrito se rechaza con un mensaje claro", () => {
    const broken = { ...exponaval, brand: { ...exponaval.brand, emailLogo: { ...exponaval.brand.emailLogo, src: "logo.png" } } };
    expect(() => validateConfig(broken)).toThrow(/la ruta del logo empieza con \//);
  });

  it("los ids de empresa y de sala no se repiten entre eventos de forma que choquen dentro de uno mismo", () => {
    for (const cfg of Object.values(allEvents)) {
      expect(new Set(cfg.companies.map((c) => c.id)).size).toBe(cfg.companies.length);
      expect(cfg.rooms.length).toBeGreaterThan(0);
    }
  });
});

describe("Exponaval: horario distinto cada día, bloques de 30 minutos", () => {
  it("martes 1: de 10:00 a 17:00 (14 bloques)", () => {
    const times = slotTimesForDay("2026-12-01", exponaval);
    expect(times).toHaveLength(14);
    expect([times[0], times[13]]).toEqual(["10:00", "16:30"]);
  });

  it("miércoles 2: de 09:00 a 17:00 (16 bloques)", () => {
    const times = slotTimesForDay("2026-12-02", exponaval);
    expect(times).toHaveLength(16);
    expect([times[0], times[15]]).toEqual(["09:00", "16:30"]);
  });

  it("jueves 3: de 09:00 a 15:00 (12 bloques)", () => {
    const times = slotTimesForDay("2026-12-03", exponaval);
    expect(times).toHaveLength(12);
    expect([times[0], times[11]]).toEqual(["09:00", "14:30"]);
  });

  it("la grilla cubre el horario más amplio: 16 filas, de 09:00 a 16:30", () => {
    const rows = allSlotTimes(exponaval);
    expect(rows).toHaveLength(16);
    expect([rows[0], rows[15]]).toEqual(["09:00", "16:30"]);
    // El martes no abre a las 09:00 ni 09:30, y el jueves cierra a las 15:00: esas filas quedan cerradas ese día.
    expect(slotTimesForDay("2026-12-01", exponaval)).not.toContain("09:00");
    expect(slotTimesForDay("2026-12-03", exponaval)).not.toContain("15:00");
  });

  it("Finlandia, con el mismo horario todos los días, mantiene su grilla de siempre", () => {
    const rows = allSlotTimes(finlandia);
    expect(rows).toHaveLength(12);
    for (const day of finlandia.schedule.days) expect(slotTimesForDay(day.date, finlandia)).toEqual(rows);
  });

  it("tiene una sola empresa, con el stand como lugar", () => {
    expect(exponaval.companies).toEqual([expect.objectContaining({ id: "wartsila", name: "Wärtsilä" })]);
    expect(exponaval.rooms[0].name).toBe("Espacio Riesco · Stand N-642");
  });
});

describe("Exponaval: reservas con su horario", () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let ex: Awaited<ReturnType<typeof createTestContext>>;
  let seller: string;

  const input = (overrides: Partial<BookingInput> = {}): BookingInput => ({
    date: "2026-12-02",
    time: "10:00",
    title: "Demo de motores",
    requesterName: "Vendedor Uno",
    requesterCompany: "Naviera Austral",
    targetCompanyId: "wartsila",
    requesterEmail: "ventas@wartsila.example",
    ...overrides,
  });

  beforeEach(async () => {
    ctx = await createTestContext();
    await seedReference(ctx.db, exponaval);
    ex = { ...ctx, cfg: exponaval };
    seller = (
      await createStaffUser(ex, { name: "Equipo de ventas", email: "", username: "ventas", password: "clave-segura-2026", companyId: "wartsila" })
    ).id;
  });

  afterEach(async () => {
    await ctx.close();
  });

  async function expectInvalid(promise: Promise<unknown>) {
    const err = await promise.then(
      () => {
        throw new Error("se esperaba un error y no hubo");
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(BookingError);
    expect((err as BookingError).code).toBe("INVALID");
  }

  it("acepta los horarios de cada día", async () => {
    await createMeeting(ex, input({ date: "2026-12-01", time: "10:00" }), seller);
    await createMeeting(ex, input({ date: "2026-12-02", time: "09:00" }), seller);
    await createMeeting(ex, input({ date: "2026-12-03", time: "14:30" }), seller);
    expect((await listAgenda(ex, { full: true })).meetings).toHaveLength(3);
  });

  it("rechaza lo que cae fuera del horario de ese día", async () => {
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-01", time: "09:00" }), seller)); // el martes abre a las 10:00
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-01", time: "09:30" }), seller));
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-01", time: "17:00" }), seller)); // cierra a las 17:00
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-03", time: "15:00" }), seller)); // el jueves cierra a las 15:00
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-02", time: "10:15" }), seller)); // no es inicio de bloque
    await expectInvalid(createMeeting(ex, input({ date: "2026-12-04", time: "10:00" }), seller)); // fuera de los días de la feria
  });

  it("cada reunión dura 30 minutos", async () => {
    await createMeeting(ex, input(), seller);
    const [row] = await ctx.db.select().from(bookings);
    expect(row.endsAt.getTime() - row.startsAt.getTime()).toBe(30 * 60_000);
  });

  it("un horario no se puede reservar dos veces ni retener mientras alguien lo reserva", async () => {
    await acquireHold(ex, { date: "2026-12-02", time: "11:00" }, "dispositivo-a-0123456789");
    await expect(acquireHold(ex, { date: "2026-12-02", time: "11:00" }, "dispositivo-b-0123456789")).rejects.toBeInstanceOf(BookingError);
    await createMeeting(ex, input({ time: "10:00" }), seller);
    await expect(createMeeting(ex, input({ time: "10:00" }), seller)).rejects.toBeInstanceOf(BookingError);
  });

  it("una empresa de otro evento no existe aquí", async () => {
    await expectInvalid(createMeeting(ex, input({ targetCompanyId: "empresa-a" }), seller));
  });

  it("el usuario general se crea sin correo y entra con su usuario", async () => {
    const [user] = await ex.db.query.staffUsers.findMany();
    expect(user.email).toBeNull();
    expect(user.companyId).toBe("wartsila");
    expect([...ex.accounts.store.values()][0].email).toBe("ventas@usuarios.agendareunion.cl");
  });

  it("el correo de confirmación lleva el lugar, el logo de Wärtsilä y la hora del bloque de 30 minutos", async () => {
    process.env.ADMIN_SESSION_SECRET = "clave-de-prueba-de-32-caracteres-o-mas"; // el enlace de cancelar se firma con ella
    try {
      await createMeeting(ex, input({ date: "2026-12-02", time: "09:30" }), seller, { siteUrl: "https://agendareunion.cl" });
    } finally {
      delete process.env.ADMIN_SESSION_SECRET;
    }
    const html = ex.mail.sent[0].html;
    expect(html).toContain("Agenda Wärtsilä · EXPONAVAL 2026");
    expect(html).toContain("Espacio Riesco · Stand N-642");
    expect(html).toContain('src="https://agendareunion.cl/exponaval/logo-correo.png"');
    expect(html).toContain('alt="Wärtsilä"');
    expect(html).toContain("background:#ffffff"); // el logo va sobre una base blanca
    expect(html).toContain("09:30 – 10:00 · 30 min");
    expect(html).toContain("Miércoles, 2 de diciembre de 2026");
    expect(html).not.toContain("Finlandia");
    expect(html).toContain("https://agendareunion.cl/cancelar/");
  });
});

describe("fechas y horarios del evento activo en la interfaz", () => {
  it("rangos de fechas", () => {
    expect(formatDateRange("2026-12-01", "2026-12-03")).toBe("1 – 3 de diciembre, 2026");
    expect(formatDateRange("2026-11-30", "2026-12-06")).toBe("30 de noviembre – 6 de diciembre, 2026");
    expect(formatDateRangeShort("2026-12-01", "2026-12-03")).toBe("1 – 3 dic");
    expect(formatDateRangeShort("2026-11-30", "2026-12-06")).toBe("30 nov – 6 dic");
    expect(monthShort("2026-12-01")).toBe("dic");
  });

  it("el evento activo por defecto (Finlandia) muestra un solo horario para los tres días", () => {
    expect(hoursByDay()).toEqual([{ label: "", hours: "09:45 – 18:45" }]);
  });
});

describe("SQL para la base de un evento nuevo", () => {
  it("deja una base vacía lista: tablas, empresas y sala del evento, y migraciones registradas", async () => {
    const client = new PGlite();
    try {
      await client.exec(buildSchemaSql(exponaval));
      const names = async (sql: string) => (await client.query<{ n: string }>(sql)).rows.map((r) => r.n);
      expect(await names(`select table_name n from information_schema.tables where table_schema = 'public' order by 1`)).toEqual([
        "blocks", "bookings", "companies", "rooms", "slot_holds", "staff_users",
      ]);
      expect(await names(`select id n from companies`)).toEqual(["wartsila"]);
      expect(await names(`select name n from rooms`)).toEqual(["Espacio Riesco · Stand N-642"]);
      // Columnas de las migraciones más recientes: creador de la reunión y correo opcional.
      expect(await names(`select column_name n from information_schema.columns where table_name = 'bookings' and column_name = 'created_by'`)).toEqual(["created_by"]);
      expect(await names(`select is_nullable n from information_schema.columns where table_name = 'staff_users' and column_name = 'email'`)).toEqual(["YES"]);
      // drizzle ve todas las migraciones como aplicadas: migrar de nuevo no hace nada ni falla.
      const db = drizzle(client);
      await migrate(db, { migrationsFolder: "./drizzle" });
      expect(await names(`select count(*)::text n from "drizzle"."__drizzle_migrations"`)).toEqual(["8"]);
    } finally {
      await client.close();
    }
  });
});
