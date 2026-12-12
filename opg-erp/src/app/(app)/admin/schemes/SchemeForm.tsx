import { ActionForm, Field, Sec, Submit } from "@/components/forms";
import { saveScheme } from "../actions";
import { toNum } from "@/lib/money";

type S = { id: string; code: string; name: string; department: string | null; division: string | null; workOrderNo: string | null; agreementValue: unknown; startDate: Date | null; endDate: Date | null; location: string | null; managerName: string | null; progress: number; liveBilling: boolean; zones: { name: string }[] } | null;
const d = (x: Date | string | null | undefined) => { if (!x) return undefined; const t = new Date(x); return Number.isNaN(t.getTime()) ? undefined : t.toISOString().slice(0, 10); };
export default function SchemeForm({ s }: { s: S }) {
  return (
    <ActionForm action={saveScheme.bind(null, s?.id ?? null)} className="form c3" footer={<div style={{ marginTop: 12 }}><Submit>{s ? "Save changes" : "Create scheme"}</Submit></div>}>
      <Sec>Scheme</Sec>
      <Field name="code" label="Scheme code" required defaultValue={s?.code} placeholder="e.g. DDR-WSS" hint="Used in bill and complaint numbers" />
      <Field name="name" label="Scheme / project name" required defaultValue={s?.name} placeholder="e.g. Dhandera_WSS" />
      <Field name="department" label="Department / client" defaultValue={s?.department} />
      <Field name="division" label="Division" defaultValue={s?.division} /><Field name="workOrderNo" label="Work order / agreement no." defaultValue={s?.workOrderNo} />
      <Field name="agreementValue" label="Agreement value (₹)" type="number" min={0} defaultValue={s ? toNum(s.agreementValue as never) : 0} />
      <Field name="startDate" label="Start date" type="date" defaultValue={d(s?.startDate)} /><Field name="endDate" label="Completion date" type="date" defaultValue={d(s?.endDate)} />
      <Field name="location" label="Location" defaultValue={s?.location} /><Field name="managerName" label="Project manager" defaultValue={s?.managerName} />
      <Field name="progress" label="Physical progress %" type="number" min={0} defaultValue={s?.progress ?? 0} />
      <Field name="liveBilling" label="Live water billing (consumer readings & instant bills)" type="checkbox" defaultValue={String(!!s?.liveBilling)} />
      <Sec>Zones / areas</Sec>
      <Field name="zones" label="Zones (one per line)" type="textarea" full defaultValue={s?.zones.map((z) => z.name).join("\n")} hint="Zones in use by MB entries or consumers cannot be removed" />
    </ActionForm>
  );
}
