"use client";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Shows ?msg= / ?err= after a server action redirect, then cleans the URL. */
export default function Flash() {
  const sp = useSearchParams(); const router = useRouter(); const path = usePathname();
  const msg = sp.get("msg"), err = sp.get("err");
  const [show, setShow] = useState<{ t: string; e: boolean } | null>(null);
  useEffect(() => {
    if (!msg && !err) return;
    setShow({ t: (msg ?? err)!, e: !!err });
    const q = new URLSearchParams(sp.toString()); q.delete("msg"); q.delete("err");
    router.replace(path + (q.toString() ? "?" + q : ""), { scroll: false });
    const t = setTimeout(() => setShow(null), 4500);
    return () => clearTimeout(t);
  }, [msg, err]); // eslint-disable-line react-hooks/exhaustive-deps
  return show ? <div className={`flash ${show.e ? "err" : ""}`} role="status">{show.t}</div> : null;
}
