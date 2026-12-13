import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import Flash from "@/components/Flash";
import PrintHandler from "@/components/PrintHandler";
import { can, requireUser } from "@/lib/auth";
import { NAV, type NavGroup, type NavItem } from "@/lib/nav";
import { allowedSchemes, selectedSchemeId } from "@/lib/scope";
import ChangePassword from "@/components/ChangePassword";
import { PhotoPolicyProvider } from "@/components/forms";
import { photoRules } from "@/lib/photo-policy";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  // Only modules the user is authorised for appear in the menu (server enforces access too).
  const ok = (i: NavItem) => "section" in i || (can(u, i.module, i.action ?? "view") && (!i.also || can(u, i.also, "view")));
  const groups: NavGroup[] = [];
  for (const g of NAV) {
    if (g.href) { if (can(u, g.module!, "view")) groups.push(g); continue; }
    if (g.module && !can(u, g.module, "view")) {
      // No right on the group's own module: hide the group, keep the other-module links reachable.
      const rest = (g.items ?? []).filter((i) => "href" in i && i.module !== g.module && ok(i));
      if (rest.length && g.alt) groups.push({ label: g.alt, icon: g.icon, items: rest });
      continue;
    }
    groups.push({ ...g, items: (g.items ?? []).filter(ok) });
  }
  const nav: NavGroup[] = groups
    .filter((g) => !!g.href || (g.items ?? []).some((i) => "href" in i))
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
