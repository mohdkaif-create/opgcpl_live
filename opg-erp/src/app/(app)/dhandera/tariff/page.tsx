import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, toNum } from "@/lib/money";
import type { Slab } from "@/lib/calc";
import { Badge, PageHead } from "@/components/ui";
import { ActionForm, Field, Sec, Submit } from "@/components/forms";
import { saveTariff } from "../actions";
import SlabRows from "./SlabRows";

export default async function TariffPage() {
  const u = await pagePerm("billing");
  const versions = await db.tariff.findMany({ orderBy: { version: "desc" } });
  const t = versions[0];
  const edit = can(u, "billing", "approve");
  return (
    <>
      <PageHead title="Tariff & Billing Settings" sub="Versioned by effective date · each bill stores a snapshot of the tariff used" crumbs={[["Dhandera Work"]]}><Badge s={t?.confirmed ? "APPROVED" : "PENDING_CONFIRMATION"} /></PageHead>
      {!t?.confirmed && <div className="note" style={{ marginBottom: 14 }}>Tariff rates are <b>not yet confirmed by OPG / the department</b>. Until rates are saved and marked confirmed, bills use placeholder ₹{toNum(t?.placeholderRate ?? 12)}/unit + ₹{toNum(t?.placeholderFixed ?? 50)} fixed and are labelled provisional.</div>}
      <ActionForm action={saveTariff} className="grid g2" footer={edit ? <div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><Submit>Save as new version</Submit></div> : <div className="note i" style={{ marginTop: 14 }}>Read only — tariff changes need billing approve permission.</div>}>
        <div className="card"><div className="ch"><h3>Slab rates</h3></div><div className="cb">
          <SlabRows initial={(t?.slabs as Slab[] | null) ?? []} />
          <div className="form c2">
            <Field name="fixedCharge" label="Fixed charge (₹ / bill)" type="number" min={0} defaultValue={toNum(t?.fixedCharge ?? 0)} /><Field name="minCharge" label="Minimum charge (₹)" type="number" min={0} defaultValue={toNum(t?.minCharge ?? 0)} />
            <Field name="meterRent" label="Meter rent (₹ / month)" type="number" min={0} defaultValue={toNum(t?.meterRent ?? 0)} /><Field name="latePct" label="Late payment (% / month)" type="number" min={0} defaultValue={toNum(t?.latePct ?? 0)} />
            <Field name="effectiveFrom" label="Effective from" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} /><Field name="confirmed" label="Mark as confirmed by client" type="checkbox" defaultValue={String(!!t?.confirmed)} />
            <Sec>Placeholder (used until confirmed)</Sec>
            <Field name="placeholderRate" label="Placeholder ₹ / unit" type="number" min={0} defaultValue={toNum(t?.placeholderRate ?? 12)} /><Field name="placeholderFixed" label="Placeholder fixed ₹" type="number" min={0} defaultValue={toNum(t?.placeholderFixed ?? 50)} />
          </div>
        </div></div>
        <div className="card"><div className="ch"><h3>Billing schedule</h3></div><div className="cb"><div className="form c2">
          <Field name="readingStart" label="Reading window start" type="time" required defaultValue={t?.readingStart ?? "17:00"} /><Field name="readingEnd" label="Reading window end" type="time" required defaultValue={t?.readingEnd ?? "18:00"} />
          <Field name="generateAt" label="Scheduled bill generation" type="time" required defaultValue={t?.generateAt ?? "18:30"} /><Field name="dueDays" label="Due date (days after bill)" type="number" required min={1} defaultValue={t?.dueDays ?? 15} />
          <Field name="instantBilling" label="Instant bill after reading" type="checkbox" defaultValue={String(t?.instantBilling ?? true)} /><Field name="photoRequired" label="Photo mandatory for bill" type="checkbox" defaultValue={String(t?.photoRequired ?? true)} />
        </div></div>
          <div className="ch" style={{ borderTop: "1px solid var(--line)" }}><h3>Tariff versions</h3></div>
          <table className="t"><tbody>{versions.map((v) => <tr key={v.id}><td><b>v{v.version}</b></td><td>from {fmtDate(v.effectiveFrom)}</td><td>{((v.slabs as Slab[]) ?? []).length} slab(s) · fixed ₹{toNum(v.fixedCharge)}</td><td className="small muted">{fmtDateTime(v.createdAt)}</td><td><Badge s={v.confirmed ? "APPROVED" : "PENDING_CONFIRMATION"} /></td></tr>)}</tbody></table>
        </div>
      </ActionForm>
    </>
  );
}
