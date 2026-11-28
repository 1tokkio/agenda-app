import "@/styles/untitled-theme.css";
import { AgendaProvider } from "@/agenda/store";
import { Landing } from "@/agenda/Landing";
import { PublicShell } from "@/agenda/PublicShell";
import { PublicView } from "@/agenda/PublicView";
import { currentUser } from "@/lib/admin-auth";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

// Sin sesión se ve la página de inicio, con el botón para ingresar. Con sesión, la agenda de la reunión: solo usuarios
// creados por el administrador. Los datos llegan desde /api/agenda.
export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const user = await currentUser();
  if (!user) return <Landing />;
  return (
    <div className={`untitled ${config.brand.theme} min-h-screen`}>
      <AgendaProvider mode="public">
        <PublicShell user={{ name: user.name, email: user.email ?? "" }} isAdmin={user.role === "admin"}>
          <PublicView startFullscreen={(await searchParams).pantalla === "completa"} />
        </PublicShell>
      </AgendaProvider>
    </div>
  );
}
