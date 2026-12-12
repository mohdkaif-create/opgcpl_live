import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { stockByGodown } from "@/lib/stock";
import { toNum } from "@/lib/money";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, GpsField, Sec, Submit } from "@/components/forms";
import ConsumerSign from "./ConsumerSign";
import { installHsc } from "../actions";
import AppPicker from "./AppPicker";

export default async function HscInstall({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  const u = await pagePerm("hsc", "create");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const { app } = await searchParams;
  const [apps, godowns, items, stock] = await Promise.all([
    db.hscApplication.findMany({ where: { status: "APPROVED", schemeId: { in: schemes.map((s) => s.id) } }, orderBy: { appNo: "desc" } }),
    db.godown.findMany(), db.item.findMany({ where: { kind: "PRODUCT", deletedAt: null }, orderBy: [{ category: "asc" }, { name: "asc" }] }), stockByGodown(db),
  ]);
  const a = apps.find((x) => x.id === app);
  const stockOf = (itemId: string) => stock.filter((s) => s.itemId === itemId).reduce((t, s) => t + toNum(s._sum.qty), 0);
  const defaults: Record<string, number> = { "Saddle 90 mm": 1, "FTA Adapter 20 mm": 1, "FTA Elbow 20 mm": 1, "CI End Plug 15 mm": 1, "MDPE Pipe 15 mm": 3, "AMR Water Meter 15 mm": 1 };
  return (
    <>
      <PageHead title="HSC Installation Form" sub="HSC / water meter installation — after approval the consumer and meter are activated for billing" crumbs={[["Measurement"]]} />
      <div className="card cb">
        <AppPicker apps={apps.map((x) => ({ id: x.id, label: [x.appNo, x.applicantName, x.phone, x.idProofNo].filter(Boolean).join(" · ") }))} selected={app ?? ""} />
        <ActionForm key={app ?? "none"} action={installHsc} encType className="form c3" footer={<div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><Submit>Submit installation</Submit></div>}>
          <input type="hidden" name="applicationId" value={a?.id ?? ""} />
          <Sec>Installation</Sec>
          <Field name="timestamp" label="Timestamp" readOnly defaultValue={new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} /><Field name="userEmail" label="User email" readOnly defaultValue={u.email} />
          <Field name="schemeId" label="Scheme name" type="select" required options={schemes.map((s) => [s.id, s.name])} defaultValue={a?.schemeId} />
          <Field name="installedOn" label="Installed on" type="select" required options={[["EXISTING_HSC", "Existing HSC"], ["NEW_HSC", "New HSC"]]} defaultValue={a ? "NEW_HSC" : undefined} />
          <Field name="contractor" label="Contractor" type="select" required options={["OPG", "Shiv Shakti Infra", "Israr Constructions"]} />
          <Field name="meterNo" label="Meter no." required placeholder="type the meter number" hint="Consumer code is taken from the last 7 digits" /><Field name="initialReading" label="Initial meter reading" type="number" required defaultValue={0} min={0} />
          <Sec>Consumer</Sec>
          <Field name="consumerName" label="Consumer name" required defaultValue={a?.applicantName} /><Field name="fatherName" label="Father / husband name" required defaultValue={a?.fatherName} />
          <Field name="phone" label="Contact no." type="tel" required maxLength={10} defaultValue={a?.phone} /><Field name="address" label="Address" required full defaultValue={a?.address} />
          <Field name="zone" label="Zone" defaultValue={a?.zone} /><GpsField required /><Field name="pipeId" label="Pipe ID" required /><Field name="startNode" label="Start node" required /><Field name="endNode" label="End node" required />
          <Sec>Household &amp; ID</Sec>
          <Field name="gender" label="Gender" type="select" options={["Male", "Female", "Other"]} defaultValue={a?.gender} />
          <Field name="idProofType" label="ID proof (Aadhaar / Voter / Electric / Ration)" type="select" required options={["Aadhaar", "Voter ID", "Electricity bill", "Ration card"]} defaultValue={a?.idProofType} />
          <Field name="idProofNo" label="ID proof no." required defaultValue={a?.idProofNo} /><Field name="caste" label="Caste category" type="select" options={["General", "OBC", "SC", "ST", "Prefer not to say"]} defaultValue={a?.caste} />
          <Field name="maleCount" label="No. of male" type="number" min={0} defaultValue={a?.maleCount} /><Field name="femaleCount" label="No. of female" type="number" min={0} defaultValue={a?.femaleCount} />
          <Sec>Fittings used (issued from store) — every line editable</Sec>
          <Field name="godownId" label="Issue from store" type="select" required options={godowns.map((g) => [g.id, g.name])} />
          <div className="full"><table className="t"><thead><tr><th>Fitting / material</th><th>Category</th><th>Qty</th><th>Note</th><th className="num">Available (all stores)</th></tr></thead><tbody>
            {items.map((it) => <tr key={it.id}><td>{it.name}</td><td className="small muted">{it.category}</td><td><input className="input" type="number" min={0} step="any" name={`fit_${it.id}`} defaultValue={defaults[it.name.replace(" PE-100", "")] ?? ""} style={{ width: 90, textAlign: "center" }} /></td><td><input className="input" name={`fitnote_${it.id}`} placeholder="optional" style={{ minWidth: 140 }} /></td><td className="num muted">{stockOf(it.id)} {it.unit}</td></tr>)}
          </tbody></table></div>
          <Sec>Photos &amp; signatures</Sec>
          <Field name="meter1" label="Meter image 1" type="photo" /><Field name="meter2" label="Meter image 2" type="photo" /><Field name="householdDoc" label="Household document image" type="photo" />
          <ConsumerSign fromApplication={a?.signature ?? null} applicantName={a?.applicantName ?? null} />
        </ActionForm>
      </div>
    </>
  );
}
