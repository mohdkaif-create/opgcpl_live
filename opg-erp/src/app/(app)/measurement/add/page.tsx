import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { toNum } from "@/lib/money";
import { executedMap } from "@/server/mb";
import { activeContractors } from "@/lib/masters";
import { PageHead } from "@/components/ui";
import MbEntry from "./MbEntry";

export default async function AddMeasurement({ searchParams }: { searchParams: Promise<{ scheme?: string; po?: string; contractor?: string }> }) {
  const u = await pagePerm("measurement", "create");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const ids = schemes.map((s) => s.id);
  const [boq, pipes, zones, exec, contractors] = await Promise.all([
    db.boqItem.findMany({ where: { schemeId: { in: ids }, deletedAt: null }, orderBy: { srNo: "asc" } }),
    db.designPipe.findMany({ where: { schemeId: { in: ids } }, orderBy: { pipeId: "asc" } }),
    db.zone.findMany({ where: { schemeId: { in: ids } } }),
    executedMap(db),
    activeContractors(),
  ]);
  // Purchase orders this work can be booked against. The rate on the matching PO line is what
  // OPG pays the contractor, and it is kept apart from the BOQ rate the department pays OPG.
  const pos = await db.document.findMany({
    where: { type: "PURCHASE_ORDER", status: { notIn: ["CANCELLED"] }, OR: [{ schemeId: { in: ids } }, { schemeId: null }] },
    include: { lines: { select: { description: true, rate: true, unit: true } } },
    orderBy: { date: "desc" }, take: 150,
  });
  const partyOf = new Map((await db.party.findMany({ where: { id: { in: [...new Set(pos.map((p) => p.partyId))] } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]));
  const { scheme, po, contractor } = await searchParams;
  return (
    <>
      <PageHead title="Add Measurement" sub="Bulk / single module · items come from the BOQ master of the selected scheme" crumbs={[["Measurement"]]}>
        <a className="btn" href="/admin/mb-upload">Upload Excel</a>
      </PageHead>
      <MbEntry
        initialScheme={scheme ?? ""}
        initialPo={po ?? ""}
        initialContractor={contractor ?? ""}
        schemes={schemes.map((s) => ({ id: s.id, name: s.name, code: s.code }))}
        boq={boq.map((b) => ({ id: b.id, schemeId: b.schemeId, srNo: b.srNo, category: b.category, description: b.description, unit: b.unit, qty: toNum(b.quantity), rate: toNum(b.rate), exec: toNum(exec.get(b.id)) }))}
        pipes={pipes.map((p) => ({ schemeId: p.schemeId, pipeId: p.pipeId, startNode: p.startNode, stopNode: p.stopNode, length: toNum(p.length), material: p.material ?? "", zone: p.zone ?? "" }))}
        zones={zones.map((z) => ({ schemeId: z.schemeId, name: z.name }))}
        contractors={contractors.map((c) => c.name)}
        pos={pos.map((p) => ({
          id: p.id, schemeId: p.schemeId, label: `${p.number} · ${partyOf.get(p.partyId) ?? "party"}`,
          lines: p.lines.map((l) => ({ name: l.description ?? "", rate: toNum(l.rate), unit: l.unit ?? "" })),
        }))}
      />
    </>
  );
}
