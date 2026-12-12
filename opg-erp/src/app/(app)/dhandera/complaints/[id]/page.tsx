import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import { maskPhone } from "@/lib/constants";
import { Badge, KV, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { complaintStep } from "../../actions";

const NEXT: Record<string, string> = { OPEN: "ASSIGNED", ASSIGNED: "IN_PROGRESS", IN_PROGRESS: "RESOLVED", ESCALATED: "IN_PROGRESS", RESOLVED: "CLOSED" };
export default async function ComplaintPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("dhandera");
  const c = await db.complaint.findUnique({ where: { id: (await params).id } });
  if (!c) notFound();
  assertScheme(u, c.schemeId);
  const hist = (c.history as { at: string; by: string; status: string; note?: string }[] | null) ?? [];
  const nx = NEXT[c.status]; const staff = nx === "ASSIGNED" ? await db.staff.findMany({ where: { status: "ACTIVE", kind: "STAFF" }, orderBy: { name: "asc" } }) : [];
  const canEdit = can(u, "dhandera", "edit") && (nx !== "CLOSED" || can(u, "dhandera", "approve"));
  return (
    <>
      <PageHead title={`Complaint ${c.complaintNo}`} sub={`${c.source} · ${fmtDateTime(c.createdAt)} · ${c.type}`} crumbs={[["Dhandera Work"], ["Complaint Register", "/dhandera/complaints"]]}>
        {c.consumerId && can(u, "billing", "create") && /meter|bill/i.test(c.type) && <Link className="btn" href={`/dhandera/reading?c=${c.consumerId}`}>Take fresh reading</Link>}
      </PageHead>
      <div className="grid g21">
        <div className="card cb">
          <div style={{ marginBottom: 10 }}><Badge s={c.status} /> {c.priority !== "Normal" && <Badge s={c.priority.toUpperCase()} />}</div>
          <KV cols={3} items={[["Consumer code", c.consumerCode ?? "—"], ["Name", c.name], ["Number", maskPhone(c.phone, u.viewPersonal)], ["Meter number", c.meterNo ?? "—"], ["Demand number", c.demandNo ?? "—"], ["Assigned to", c.assignedTo ?? "—"], ["Address", c.address], ["Description", c.description], ["Resolved at", c.resolvedAt ? fmtDateTime(c.resolvedAt) : "—"]]} />
          {c.attachmentId && <div style={{ marginTop: 12 }}><a href={`/api/files/${c.attachmentId}`} target="_blank">📎 View attachment</a></div>}
          {/meter|bill/i.test(c.type) && <div className="note i small" style={{ marginTop: 12 }}>Billing / meter complaint: take a fresh reading to verify before resolving.</div>}
          {canEdit && (nx || c.status !== "CLOSED") && (
            <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
              <ActionForm action={complaintStep} className="form" footer={<div style={{ display: "flex", gap: 8, marginTop: 10 }}>{nx && <Submit name="op" value="NEXT">Mark {nx.replace("_", " ").toLowerCase()}</Submit>}{!["RESOLVED", "CLOSED", "ESCALATED"].includes(c.status) && <Submit className="btn d" name="op" value="ESCALATE" formNoValidate>Escalate</Submit>}{c.status === "RESOLVED" && <Submit className="btn" name="op" value="REOPEN" formNoValidate>Reopen</Submit>}</div>}>
                <input type="hidden" name="id" value={c.id} />
                {nx === "ASSIGNED" && <Field name="assignedTo" label="Assign to" type="select" options={staff.map((s) => `${s.role ?? "Staff"}: ${s.name}`)} />}
                <Field name="note" label={nx === "ASSIGNED" ? "Remarks (optional)" : "Remarks"} type="textarea" full />
              </ActionForm>
            </div>
          )}
        </div>
        <div className="card"><div className="ch"><h3>Timeline</h3></div><div className="cb"><ul className="tl">{hist.map((h, i) => <li key={i}><b>{h.status.replace("_", " ")}</b> · {fmtDateTime(new Date(h.at))}<div className="small muted">{h.by}{h.note ? ` — ${h.note}` : ""}</div></li>)}</ul></div></div>
      </div>
    </>
  );
}
