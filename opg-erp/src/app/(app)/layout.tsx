import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import Flash from "@/components/Flash";
import PrintHandler from "@/components/PrintHandler";
import { can, requireUser } from "@/lib/auth";
import { NAV, type NavGroup } from "@/lib/nav";
import { allowedSchemes, selectedSchemeId } from "@/lib/scope";
import ChangePassword from "@/components/ChangePassword";
import { PhotoPolicyProvider } from "@/components/forms";
import { photoRules } from "@/lib/photo-policy";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  // Only modules the user is authorised for appear in the menu (server enforces access too).
  const nav: NavGroup[] = NAV.map((g) => (g.href ? (can(u, g.module!, "view") ? g : null) : { ...g, items: (g.items ?? []).filter((i) => "section" in i || can(u, i.module, i.action ?? "view")) }))
    .filter((g): g is NavGroup => !!g && (!!g.href || (g.items ?? []).some((i) => "href" in i)))
    .map((g) => (g.items ? { ...g, items: g.items.filter((it, k, arr) => !("section" in it) || (arr[k + 1] && "href" in arr[k + 1])) } : g));
  const schemes = await allowedSchemes(u);
  const sel = (await selectedSchemeId(u)) ?? "all";
  const photo = await photoRules(u.role);
  return (
    <PhotoPolicyProvider value={photo}>
    <div className="app">
      <Sidebar nav={nav} />
      <div className="main">
        <Topbar schemes={schemes.map((s) => ({ id: s.id, name: s.name }))} selected={sel} user={{ name: u.name, role: u.role }} />
        <main className="content">{u.mustChangePwd ? <ChangePassword forced /> : children}</main>
      </div>
      <Suspense><Flash /></Suspense>
      <PrintHandler />
    </div>
    </PhotoPolicyProvider>
  );
}
