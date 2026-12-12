"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Menu, Bell, Search } from "./icons";
import { setSchemeAction, logoutAction } from "@/app/(app)/shell-actions";

export default function Topbar({ schemes, selected, user }: { schemes: { id: string; name: string }[]; selected: string; user: { name: string; role: string } }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <header className="topbar no-print">
      <button className="ib" title="Menu" onClick={() => document.getElementById("sidebar")?.classList.toggle("collapsed")}><Menu size={18} /></button>
      <select className="select" value={selected} onChange={(e) => start(async () => { await setSchemeAction(e.target.value); router.refresh(); })} aria-label="Scheme">
        <option value="all">All schemes</option>
        {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <div className="grow" />
      <form action="/search" className="srch hide-m"><Search size={15} /><input className="input" name="q" placeholder="Search MB, HSC ID, meter, party, invoice…" /></form>
      <a className="ib" href="/operations/approvals" title="Approvals"><Bell size={18} /></a>
      <div className="av" title={`${user.name} · ${user.role}`}>{user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</div>
      <form action={logoutAction}><button className="btn sm">Sign out</button></form>
    </header>
  );
}
