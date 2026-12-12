import Link from "next/link";
import { can } from "@/lib/auth";
import type { CurrentUser } from "@/lib/auth";
import { Note, PageHead } from "@/components/ui";

/** Empty state for the water-billing screens before the client's tariff has been entered. */
export default function NoTariff({ perm }: { perm: CurrentUser }) {
  return (
    <>
      <PageHead title="Water billing" sub="Set the tariff before taking readings or raising bills" crumbs={[["Dhandera Work"]]} />
      <div className="card"><div className="cb">
        <Note>No tariff has been set yet, so no bill can be calculated. Enter the slab rates, fixed charge, minimum charge and the billing day as per the client&rsquo;s approved order.</Note>
        {can(perm, "dhandera", "edit")
          ? <div style={{ marginTop: 12 }}><Link className="btn p" href="/dhandera/tariff">Set the tariff</Link></div>
          : <p className="small muted" style={{ marginTop: 10 }}>Ask an administrator to set it at Dhandera Work → Tariff.</p>}
      </div></div>
    </>
  );
}
