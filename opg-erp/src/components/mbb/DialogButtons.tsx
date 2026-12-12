"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PartyDialog from "./PartyDialog";
import ItemDialog from "./ItemDialog";

type V = Record<string, string>;
const toast = (router: ReturnType<typeof useRouter>, msg: string) => {
  const u = new URL(location.href); u.searchParams.set("msg", msg); u.searchParams.delete("err");
  router.replace(u.pathname + u.search); router.refresh();
};

/** "+ Create Party" / "Edit" button that opens the party popup on the list page. */
export function PartyButton({ label, className = "btn p", categories, id, init, type }: { label: string; className?: string; categories: string[]; id?: string; init?: V; type?: string }) {
  const [open, setOpen] = useState(false); const router = useRouter();
  return (<>
    <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
    {open && <PartyDialog id={id} init={init} type={type} categories={categories} onClose={() => setOpen(false)}
      onSaved={(p, again) => { if (!again) setOpen(false); toast(router, `Party ${p.name} saved`); }} />}
  </>);
}

/** "+ Create Item" / "Edit" button that opens the item popup on the list page. */
export function ItemButton({ label, className = "btn p", categories, units, godowns, id, init }: { label: string; className?: string; categories: string[]; units: string[]; godowns: { id: string; name: string }[]; id?: string; init?: V }) {
  const [open, setOpen] = useState(false); const router = useRouter();
  return (<>
    <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
    {open && <ItemDialog id={id} init={init} categories={categories} units={units} godowns={godowns} onClose={() => setOpen(false)}
      onSaved={(it, again) => { if (!again) setOpen(false); toast(router, `Item ${it.name} saved`); }} />}
  </>);
}
