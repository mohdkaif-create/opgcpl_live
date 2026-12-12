import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, GpsField, Submit } from "@/components/forms";
import { saveFitting } from "../actions";

const TYPES = ["Sluice valve 100 mm", "Sluice valve 80 mm", "Air valve 25 mm", "Scour valve 80 mm", "Tee 110×90", "Reducer 110×90", "Bend 90° 110 mm", "End cap 90 mm", "Fire hydrant", "Saddle 90 mm"];
export default async function NewFitting() {
  const u = await pagePerm("measurement", "create");
  const [schemes, pipes, godowns, items] = await Promise.all([allowedSchemes(u), db.designPipe.findMany({ orderBy: { pipeId: "asc" }, include: { scheme: true } }), db.godown.findMany(), db.item.findMany({ where: { kind: "PRODUCT", deletedAt: null }, orderBy: { name: "asc" } })]);
  return (
    <>
      <PageHead title="Add Fitting" sub="Valves, tees, bends and other fittings against pipe ID and node, with GPS for the fittings map" crumbs={[["Measurement"]]} />
      <div className="card cb"><ActionForm action={saveFitting} encType className="form c3" footer={<div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><a className="btn" href="/measurement/fittings">Cancel</a><Submit>Submit fitting</Submit></div>}>
        <Field name="schemeId" label="Scheme" type="select" required options={schemes.filter((s) => s.status === "ACTIVE").map((s) => [s.id, s.name])} />
        <Field name="pipeId" label="Pipe ID" required list="pipes" hint="From the distribution design master" />
        <datalist id="pipes">{pipes.map((p) => <option key={p.id} value={p.pipeId}>{p.scheme.name} · {p.startNode}→{p.stopNode}</option>)}</datalist>
        <Field name="node" label="Node" required placeholder="e.g. J-3" />
        <Field name="fittingType" label="Fitting type" type="select" required options={TYPES} />
        <Field name="quantity" label="Quantity" type="number" required defaultValue={1} min={1} />
        <GpsField required />
        <Field name="godownId" label="Issue from store (optional)" type="select" options={godowns.map((g) => [g.id, g.name])} blank="— no stock issue —" />
        <Field name="itemId" label="Stock item (if issued)" type="select" options={items.map((i) => [i.id, i.name])} blank="—" />
        <Field name="photo" label="Photo" type="photo" />
        <Field name="remarks" label="Remarks" type="textarea" full />
      </ActionForm></div>
    </>
  );
}
