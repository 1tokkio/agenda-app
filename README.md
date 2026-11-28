# AgendaFinlandia · EXPOCORMA 2026

Agendamiento de reuniones para el stand de Finlandia. Los visitantes reservan un bloque de 45 minutos
desde el tótem o desde su celular, y el personal de las empresas administra la agenda desde `/admin`.

- **Agenda pública:** `/` (tótem y dispositivos de visitantes).
- **Panel de organización:** `/admin` (calendario, reuniones, usuarios y bloqueos). Requiere PIN.
- **Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · PostgreSQL (Supabase) · Drizzle ORM · Resend.

## Desarrollo local

Requisitos: Node.js 20 o superior.

```bash
npm install
cp .env.example .env.local      # en Windows: copy .env.example .env.local
npm run db:migrate              # crea las tablas en la base local (PGlite, carpeta ./data/pglite)
npm run db:seed                 # empresas y sala del evento
npm run db:demo                 # opcional: reuniones, bloqueos y usuarios de ejemplo
npm run dev                     # http://localhost:3000
npm test                        # pruebas de reglas de reserva
```

Sin `DATABASE_URL`, la app usa la base local. Con `MAIL_PROVIDER=console` (valor por defecto en
desarrollo), los correos se muestran en la consola y se guardan en `OUTBOX_DIR`.

## Configuración del evento

Todo lo que puede cambiar vive en la configuración del evento, en [`config/events/`](config/events): nombre de la app,
subtítulo, días y horarios (cada día puede tener su propio horario), sala o stand, empresas, máximo de usuarios, colores,
logos y la página de inicio. Al arrancar, la configuración se valida y un error de formato se reporta con un mensaje claro.

## Varios eventos, un solo código

Cada evento es un archivo de `config/events/` (hoy `finlandia.ts` y `exponaval.ts`). La variable de entorno
`NEXT_PUBLIC_EVENT` elige cuál sirve cada instalación; sin ella es `finlandia`. **Cada evento se despliega por separado**,
con su propio proyecto de Vercel, su propia base en Supabase, su propio dominio y su propio remitente de correo:
así los datos de un evento nunca se mezclan con los de otro, y un arreglo en el código llega a todos.

Para un evento nuevo:

1. Crea `config/events/<id>.ts` (copia el de un evento parecido) y agrégalo a `config/event.ts`.
2. Si usa colores propios, agrega su paleta en `src/styles/untitled-theme.css` (clase = `brand.theme`) y sus logos en `public/<id>/`.
3. Crea un proyecto nuevo en Supabase y ejecuta en su SQL Editor el resultado de
   `NEXT_PUBLIC_EVENT=<id> npm run -s db:sql > <id>.sql` (migraciones, empresas y sala; se corre una sola vez).
4. Crea un proyecto nuevo en Vercel con este mismo repositorio y las variables de `.env.example`, con `NEXT_PUBLIC_EVENT=<id>`.
5. Dominio propio, remitente verificado en Resend y los usuarios del evento (ver «Acceso al panel»).

Los comandos de `npm` (`db:seed`, `db:user`, `db:sql`) también respetan `NEXT_PUBLIC_EVENT`.

## Base de datos: Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) (plan gratuito).
2. Haz clic en **Connect** (arriba, en la página principal del proyecto) y abre la pestaña **Direct** (*Connection string*). En el selector de método, elige **Transaction pooler** (puerto 6543)
   y copia la cadena. Reemplaza `[YOUR-PASSWORD]` por la contraseña de la base.
3. Aplica el esquema y los datos de referencia desde tu máquina:

   ```bash
   # PowerShell
   $env:DATABASE_URL="postgresql://..."; npm run db:migrate; npm run db:seed
   # bash
   DATABASE_URL="postgresql://..." npm run db:migrate && DATABASE_URL="postgresql://..." npm run db:seed
   ```

Las migraciones están en la carpeta [`drizzle/`](drizzle). Para cambiar el esquema, edita
[`src/db/schema.ts`](src/db/schema.ts) y ejecuta `npm run db:generate`.

## Acceso al panel: usuarios y contraseñas

La agenda es privada: solo entra quien tiene un usuario creado en la base (tabla `staff_users`). Hay dos tipos de acceso:

- **Administrador:** entra al panel `/admin`, crea usuarios y puede quitarlos.
- **Usuario de la agenda:** entra a `/` y reserva reuniones. No ve el panel.

Cada usuario tiene su cuenta en **Supabase Authentication** (usuario y contraseña; el correo es opcional: sin correo, la cuenta usa una dirección interna `usuario@usuarios.agendafinlandia.cl`, definida en `accountEmailDomain` de la configuración del evento, que no recibe correo), y su perfil (empresa, cargo, teléfono) va en la misma cuenta y en la tabla `staff_users`. La contraseña nunca se guarda en la tabla de la app. El límite es de 30 usuarios. Un administrador no puede quitarse a sí mismo ni dejar el panel sin administradores.

- **Primer administrador:** desde la carpeta del proyecto, con la misma `DATABASE_URL` de Supabase. Sin el último argumento se crea un administrador:

  ```bash
  npm run db:user -- ana.perez "una-clave-segura" "Ana Pérez" ana@empresa.cl empresa-a
  ```

  Los argumentos son: usuario, contraseña, nombre, correo (`-` para crearlo sin correo), id de la empresa (`empresa-a` … `empresa-g`) y, opcional, `member` para un usuario de la agenda.
- **Más usuarios:** los administradores los crean en **Usuarios** del panel, eligiendo el tipo de acceso.
- **Tótem:** la agenda pide sesión, así que el tótem también debe iniciar sesión con un usuario de la agenda.
- `npm run db:demo` crea usuarios de prueba con la contraseña `demo-expo-2026`. No lo ejecutes contra la base de producción.

## Correo: Resend con remitente administrativo

1. Crea una cuenta en [resend.com](https://resend.com).
2. En **Domains**, agrega un **subdominio** para enviar (por ejemplo `send.tudominio.cl`) y configura
   los registros DNS que indica Resend en ese subdominio. Espera a que el estado sea *Verified*.
   Así no chocan con el SPF y DMARC del dominio principal (por ejemplo, los del correo de GoDaddy).
3. Crea una **API Key** con permiso de envío.
4. Define el remitente administrativo, con una dirección de ese dominio, por ejemplo
   `AgendaFinlandia <agenda@send.tudominio.cl>`. Las respuestas no llegan a este remitente; el código todavía no define un `Reply-To`.

Variables: `MAIL_PROVIDER=resend`, `RESEND_API_KEY`, `MAIL_FROM`. Si faltan, la reserva se guarda igual
y el correo queda marcado como no enviado.

## Despliegue en Vercel

1. Sube el repositorio a GitHub (o usa `vercel` desde la terminal).
2. En Vercel, **Add New → Project** e importa el repositorio. El framework se detecta como Next.js.
3. En **Settings → Environment Variables** define, para *Production*:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | Cadena del pooler de Supabase |
   | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | URL del proyecto y clave service_role de Supabase (Project Settings → API Keys). Las cuentas de acceso se crean ahí |
   | `ADMIN_SESSION_SECRET` | Clave para firmar las sesiones del panel (32 caracteres o más, por ejemplo `openssl rand -hex 32`) |
   | `MAIL_PROVIDER` | `resend` |
   | `RESEND_API_KEY` | API Key de Resend |
   | `MAIL_FROM` | `AgendaFinlandia <agenda@send.tudominio.cl>` |

4. Despliega. Las migraciones ya deben estar aplicadas en Supabase (paso anterior).
5. Verifica `https://tu-proyecto.vercel.app/api/agenda` (debe responder JSON) y entra a `/admin`.

## Estructura

```
config/event.ts          elige el evento activo (NEXT_PUBLIC_EVENT)
config/events/           un archivo por evento: fechas y horarios, empresas, sala, tema, logos
src/db/                  esquema Postgres, cliente, migraciones y seed
src/lib/bookings.ts      reglas de la agenda (reservas, bloqueos, usuarios)
src/lib/booking-rules.ts validaciones compartidas
src/mail/                proveedores de correo (Resend y consola) y plantilla
src/app/api/             API pública (/api/agenda) y de administración (/api/admin)
src/agenda/              interfaz del calendario, formularios y panel
scripts/                 seed de referencia y datos de demostración
tests/                   pruebas de reglas (Vitest, sobre PGlite en memoria)
```

## Pendiente antes del evento

- Dominio y verificación de Resend para el remitente administrativo.
- Correos reales de los usuarios (las 7 empresas ya son las del evento).
- PIN de producción y datos del perfil del panel.
