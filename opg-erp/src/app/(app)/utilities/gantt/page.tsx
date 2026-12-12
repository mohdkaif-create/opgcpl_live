import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes, schemeWhere } from "@/lib/scope";
import { fmtDate } from "@/lib/money";
import { Empty, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { deleteGanttTask, saveGanttTask, setGanttProgress } from "../actions";

const DAY = 86400000;
export default async function Gantt() {
  const u = await pagePerm("utilities");
  const [tasks, schemes] = await Promise.all([db.ganttTask.findMany({ where: await schemeWhere(u), orderBy: [{ schemeId: "asc" }, { startDate: "asc" }] }), allowedSchemes(u)]);
  const sn = new Map(schemes.map((s) => [s.id, s.name]));
  const min = tasks.length ? Math.min(...tasks.map((t) => +t.startDate)) : 0, max = tasks.length ? Math.max(...tasks.map((t) => +t.endDate)) : 0, span = Math.max(DAY, max - min);
  const today = Date.now();
  return (
    <>
      <PageHead title="Gantt Chart" sub="Project schedule per scheme — bars show planned dates and progress" crumbs={[["Utilities"]]} />
      {can(u, "utilities", "create") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Add task</h3></div><div className="cb"><ActionForm action={saveGanttTask} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Add task</Submit></div>}>
        <Field name="schemeId" label="Scheme" type="select" required options={schemes.map((s) => [s.id, s.name])} /><Field name="name" label="Task" required /><Field name="owner" label="Owner" />
        <Field name="startDate" label="Start" type="date" required /><Field name="endDate" label="End" type="date" required /><Field name="progress" label="Progress %" type="number" min={0} defaultValue={0} />
      </ActionForm></div></div>}
      <div className="card"><div className="cb">{tasks.length ? <>
        <div className="small muted" style={{ marginBottom: 8 }}>{fmtDate(new Date(min))} → {fmtDate(new Date(max))}</div>
        {tasks.map((t) => { const l = ((+t.startDate - min) / span) * 100, w = Math.max(1.5, ((+t.endDate - +t.startDate) / span) * 100); const late = +t.endDate < today && t.progress < 100;
          return <div key={t.id} style={{ display: "grid", gridTemplateColumns: "230px 1fr 190px", gap: 10, alignItems: "center", padding: "5px 0", borderBottom: "1px solid #eef0f4" }}>
            <div><b>{t.name}</b><div className="small muted">{sn.get(t.schemeId)} · {fmtDate(t.startDate)}–{fmtDate(t.endDate)}{t.owner ? ` · ${t.owner}` : ""}</div></div>
            <div style={{ position: "relative", height: 18, background: "#f1f3f7", borderRadius: 4 }}><div style={{ position: "absolute", left: `${l}%`, width: `${w}%`, height: 18, background: late ? "#fecaca" : "#bfdbfe", borderRadius: 4, overflow: "hidden" }}><div style={{ width: `${t.progress}%`, height: "100%", background: late ? "#dc2626" : "#1d4ed8" }} /></div></div>
            <div style={{ display: "flex", gap: 4, alignItems: "center", justifyContent: "flex-end" }}>
              {can(u, "utilities", "edit") ? <form action={setGanttProgress} style={{ display: "flex", gap: 4 }}><input type="hidden" name="id" value={t.id} /><input name="progress" type="number" min={0} max={100} defaultValue={t.progress} style={{ width: 58 }} /><button className="btn sm">Set %</button></form> : <b>{t.progress}%</b>}
              {can(u, "utilities", "delete") && <form action={deleteGanttTask}><input type="hidden" name="id" value={t.id} /><button className="btn sm">✕</button></form>}
            </div></div>; })}
      </> : <Empty>No tasks yet — add the first one above.</Empty>}</div></div>
    </>
  );
}
