import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as loginRoute } from "../src/app/api/admin/login/route";
import { supabaseAccounts } from "../src/lib/account-provider";
import { authenticateStaff, createStaffUser } from "../src/lib/bookings";
import { createTestContext } from "./helpers";

const LEGACY_KEY = "eyJhbGciOiJIUzI1NiJ9.service-role.firma";
const NEW_KEY = "sb_secret_clave-nueva-de-prueba";

type Call = { url: string; headers: Record<string, string>; body: string };
let calls: Call[];

/** Reemplaza fetch por una respuesta fija y guarda cada llamada. */
function stubFetch(status: number, body: unknown) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
      return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    }),
  );
}

beforeEach(() => {
  process.env.SUPABASE_URL = "https://proyecto.supabase.co";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.ADMIN_SESSION_SECRET;
});

describe("claves de Supabase", () => {
  it("la clave legacy (JWT) se envía como apikey y también como Bearer", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = LEGACY_KEY;
    stubFetch(200, { access_token: "x" });
    expect(await supabaseAccounts().signIn("ventas@usuarios.example.cl", "clave")).toBe(true);
    expect(calls[0].url).toBe("https://proyecto.supabase.co/auth/v1/token?grant_type=password");
    expect(calls[0].headers.apikey).toBe(LEGACY_KEY);
    expect(calls[0].headers.Authorization).toBe(`Bearer ${LEGACY_KEY}`);
  });

  it("la clave nueva (sb_secret_) se envía solo como apikey, sin Bearer", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = NEW_KEY;
    stubFetch(200, { access_token: "x" });
    await supabaseAccounts().signIn("ventas@usuarios.example.cl", "clave");
    expect(calls[0].headers.apikey).toBe(NEW_KEY);
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it("al crear una cuenta usa los mismos encabezados", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = NEW_KEY;
    stubFetch(200, { id: "uid-1" });
    expect(await supabaseAccounts().create({ email: "a@b.cl", password: "clave-segura-1", metadata: {} as never })).toBe("uid-1");
    expect(calls[0].headers.Authorization).toBeUndefined();
  });
});

describe("motivo del rechazo en los logs", () => {
  it("registra el motivo que da Supabase, con la dirección de la cuenta y sin la contraseña", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = LEGACY_KEY;
    stubFetch(400, { error_code: "email_not_confirmed", msg: "Email not confirmed" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await supabaseAccounts().signIn("ventas@usuarios.example.cl", "mi-clave-secreta")).toBe(false);
    const text = log.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(text).toContain("ventas@usuarios.example.cl");
    expect(text).toContain("HTTP 400");
    expect(text).toContain("Email not confirmed");
    expect(text).not.toContain("mi-clave-secreta");
    expect(text).not.toContain(LEGACY_KEY);
  });

  it("registra cuando el usuario no existe en la tabla de la app", async () => {
    const ctx = await createTestContext();
    try {
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(await authenticateStaff(ctx, "Fantasma", "lo-que-sea")).toBeNull();
      expect(log.mock.calls.map((c) => c.join(" ")).join("\n")).toContain('No existe el usuario "fantasma"');
    } finally {
      await ctx.close();
    }
  });

  it("un usuario que existe con contraseña correcta entra sin registrar nada", async () => {
    const ctx = await createTestContext();
    try {
      await createStaffUser(ctx, { name: "Equipo", email: "", username: "wartsila", password: "clave-segura-2026", companyId: "empresa-a", role: "admin" });
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect((await authenticateStaff(ctx, "wartsila", "clave-segura-2026"))?.role).toBe("admin");
      expect(log).not.toHaveBeenCalled();
    } finally {
      await ctx.close();
    }
  });
});

describe("ingreso con usuario, no con correo", () => {
  const login = (username: string) =>
    loginRoute(new Request("http://localhost/api/admin/login", { method: "POST", body: JSON.stringify({ username, password: "clave" }) }));

  it("si se escribe un correo, avisa que hay que usar el usuario", async () => {
    process.env.ADMIN_SESSION_SECRET = "clave-de-prueba-de-32-caracteres-o-mas";
    const response = await login("ventas@usuarios.agendareunion.cl");
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: string }).error).toBe("Escribe tu usuario, no el correo.");
  });
});
