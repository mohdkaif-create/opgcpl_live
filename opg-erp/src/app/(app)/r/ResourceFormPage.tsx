import { notFound } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import { fmtDate } from "@/lib/money";
import { RESOURCES, resolveOptions } from "@/server/resources";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { saveResource } from "./actions";
import GstinAssist from "./GstinAssist";

export default async function ResourceFormPage({ res, id }: { res: string; id: string | null }) {
  const r = RESOURCES[res]; if (!r) notFound();
  const u = await pagePerm(r.module, id ? "edit" : "create");
  const rec = id ? await r.delegate().findUnique({ where: { id } }) : (r.generate ? await r.generate((await import("@/lib/db")).db) : {});
  if (id && !rec) notFound();
  const fields = await Promise.all(r.fields.filter((f) => !f.computed).map(async (f) => ({ ...f, opts: f.options || f.optionsFrom || f.lookup ? await resolveOptions(f, u) : undefined })));
  const val = (k: string, type?: string) => { const v = (rec as Record<string, unknown>)?.[k]; if (v == null) return null; if (type === "date") return fmtDate(v as Date); if (type === "checkbox") return v ? "true" : "false"; return String(v); };
  return (
    <>
      <PageHead title={`${id ? "Edit" : "New"} ${r.singular.toLowerCase()}`} crumbs={[[r.group, r.groupHref], [r.title, `/r/${res}`]]} />
      <div className="card"><div className="cb">
        <ActionForm action={saveResource.bind(null, res, id)} className="form c3" footer={<div className="mf" style={{ marginTop: 16, borderRadius: 8, border: "1px solid var(--line)" }}><a className="btn" href={`/r/${res}`}>Cancel</a><Submit>Save</Submit></div>}>
          {res === "parties" && <GstinAssist />}
          {fields.map((f) => <Field key={f.name} name={f.name} label={f.label} type={f.type === "tel" ? "tel" : f.type} required={f.required} full={f.full} options={f.opts} defaultValue={val(f.name, f.type)} hint={f.hint} />)}
        </ActionForm>
      </div></div>
    </>
  );
}
