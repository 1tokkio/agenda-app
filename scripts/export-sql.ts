/*
 * Imprime el SQL para dejar lista la base de un evento nuevo (migraciones + empresas y sala del evento).
 * Uso:  NEXT_PUBLIC_EVENT=exponaval npm run -s db:sql > exponaval.sql
 * (en PowerShell:  $env:NEXT_PUBLIC_EVENT="exponaval"; npm run -s db:sql > exponaval.sql)
 * Luego se pega el archivo en el SQL Editor de Supabase del proyecto nuevo.
 */
import { buildSchemaSql } from "../src/db/export-sql";
import { config } from "../src/lib/config";

process.stdout.write(buildSchemaSql(config));
