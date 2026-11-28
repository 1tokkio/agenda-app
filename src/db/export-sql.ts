import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { EventConfig } from "@config/event";

const q = (value: string) => `'${value.replace(/'/g, "''")}'`;

/**
 * SQL completo para dejar lista la base de un evento nuevo, para pegarlo en el SQL Editor de Supabase:
 * todas las migraciones en orden, el registro de que ya están aplicadas (así `npm run db:migrate` no las repite
 * si algún día se corre contra esa base) y los datos de referencia del evento (empresas y sala).
 * Se ejecuta una sola vez, en una base vacía.
 */
export function buildSchemaSql(cfg: EventConfig, folder = "./drizzle"): string {
  const journal = JSON.parse(readFileSync(join(folder, "meta/_journal.json"), "utf8")) as { entries: { tag: string; when: number }[] };

  const migrations: string[] = [];
  const applied: string[] = [];
  for (const entry of journal.entries) {
    const sql = readFileSync(join(folder, `${entry.tag}.sql`), "utf8");
    migrations.push(`-- ── ${entry.tag} ──\n${sql.trim()}\n`);
    // Mismo registro que deja drizzle al migrar: hash sha256 del archivo y la fecha de la migración.
    applied.push(`(${q(createHash("sha256").update(sql).digest("hex"))}, ${entry.when})`);
  }

  const companies = cfg.companies.map((c) => `(${q(c.id)}, ${q(c.name)}, ${q(c.color)}, ${c.logoUrl ? q(c.logoUrl) : "null"})`).join(",\n  ");
  const rooms = cfg.rooms.map((r) => `(${q(r.id)}, ${q(r.name)}, ${r.capacity})`).join(",\n  ");

  return `-- Base de datos de "${cfg.name}" (${cfg.subtitle}).
-- Pegar completo en el SQL Editor de Supabase y ejecutar UNA vez, en un proyecto nuevo y vacío.

begin;

${migrations.join("\n")}
-- ── Registro de migraciones aplicadas (para que drizzle no las repita) ──
create schema if not exists "drizzle";
create table if not exists "drizzle"."__drizzle_migrations" (id serial primary key, hash text not null, created_at bigint);
insert into "drizzle"."__drizzle_migrations" (hash, created_at) values
  ${applied.join(",\n  ")};

-- ── Datos del evento: empresas y sala ──
insert into companies (id, name, color, logo_url) values
  ${companies}
on conflict (id) do update set name = excluded.name, color = excluded.color, logo_url = excluded.logo_url;

insert into rooms (id, name, capacity) values
  ${rooms}
on conflict (id) do update set name = excluded.name, capacity = excluded.capacity;

commit;
`;
}
