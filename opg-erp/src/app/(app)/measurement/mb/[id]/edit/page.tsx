import { notFound } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, toNum, isoDate } from "@/lib/money";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { editMb } from "../../../actions";

export default async function EditMb({ params }: { params: Promise<{ id: string }> }) {
  await pagePerm("measurement", "edit");
  const { id } = await params;
  const m = await db.measurementEntry.findUnique({ where: { id } });
  if (!m) notFound();
  const boq = await db.boqItem.findMany({ where: { schemeId: m.schemeId, deletedAt: null }, orderBy: { srNo: "asc" } });
  const zones = await db.zone.findMany({ where: { schemeId: m.schemeId } });
  return (
    <>
      <PageHead title={`Edit MB #${m.mbNo}`} sub={m.status === "APPROVED" ? "This entry is approved — saving creates a new revision and sends it back for approval." : "Changes are recorded in the audit trail."} crumbs={[["Measurement"], ["MB Records", "/measurement/mb"]]} />
      <div className="card cb">
        <ActionForm action={editMb.bind(null, id)} className="form c3" footer={<div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><a className="btn" href={`/measurement/mb/${id}`}>Cancel</a><Submit>Save changes</Submit></div>}>
          <input type="hidden" name="schemeId" value={m.schemeId} />
          <Field name="mbDate" label="MB date" type="date" required defaultValue={isoDate(m.mbDate)} />
          <Field name="boqItemId" label="BOQ item" type="select" required defaultValue={m.boqItemId} options={boq.map((b) => [b.id, `${b.srNo} · ${b.description.slice(0, 60)}`])} />
          <Field name="pipeId" label="Pipe ID" required defaultValue={m.pipeId} />
          <Field name="startNode" label="Start node" defaultValue={m.startNode} /><Field name="stopNode" label="Stop node" defaultValue={m.stopNode} />
          <Field name="zone" label="Zone" type="select" defaultValue={m.zone} options={zones.map((z) => z.name)} blank="—" />
          <Field name="length" label="L" type="number" defaultValue={toNum(m.length) || ""} /><Field name="width" label="W" type="number" defaultValue={toNum(m.width) || ""} />
          <Field name="depth" label="D" type="number" defaultValue={toNum(m.depth) || ""} /><Field name="nos" label="N" type="number" defaultValue={toNum(m.nos) || ""} />
          <Field name="contractor" label="Contractor" type="select" defaultValue={m.contractor} options={["Israr Constructions", "Shiv Shakti Infra", "OPG (departmental)"]} />
          <Field name="remarks" label="Remarks" defaultValue={m.remarks} />
          <Field name="reason" label="Reason for edit" type="textarea" required full />
        </ActionForm>
      </div>
    </>
  );
}
