import "@/styles/untitled-theme.css";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/admin/AppShell";
import { AgendaProvider } from "@/agenda/store";
import { SidebarFooter } from "@/agenda/SidebarFooter";
import { currentUser } from "@/lib/admin-auth";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

// Panel solo para administradores. Los usuarios comunes vuelven a la agenda.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentUser();
  if (!admin) redirect("/login");
  if (admin.role !== "admin") redirect("/");
  const user = { name: admin.name, email: admin.email ?? "" };
  return (
    <div className={`untitled ${config.brand.theme}`}>
      <AgendaProvider mode="admin">
        <AppShell
          eventName={config.name}
          brandSubtitle={config.subtitle}
          logoText={config.logoText}
          rootLabel="Panel de organización"
          sectionTitle="Organización"
          footer={<SidebarFooter variant="admin" />}
          user={user}
        >
          {children}
        </AppShell>
      </AgendaProvider>
    </div>
  );
}
