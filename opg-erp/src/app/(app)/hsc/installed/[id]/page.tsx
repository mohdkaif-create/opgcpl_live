import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime, qty } from "@/lib/money";
import { Badge, Card, KV, PageHead } from "@/components/ui";
import { MapSvg, parseGps } from "@/components/MapSvg";
import { ConfirmButton } from "@/components/ConfirmButton";
import { setInstallationStatus } from "../../actions";

export default async function HscDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("hsc");
  const { id } = await params;
  const h = await db.hscInstallation.findUnique({ where: { id } });
  if (!h) notFound();
  const scheme = await db.scheme.findUnique({ where: { id: h.schemeId } });
  const consumer = h.consumerId ? await db.consumer.findUnique({ where: { id: h.consumerId } }) : null;
  const g = parseGps(h.gps);
  const P = (v: unknown) => (u.viewPersonal ? (v as string) : v ? "•••• (restricted)" : "—");
  const photos = ((h.photoIds as (string | null)[] | null) ?? []);
  return (
    <>
      <PageHead title={`Record details · ${h.hscCode}`} sub={<><Badge s={h.status} /> SRN {h.srn} · {fmtDateTime(h.createdAt)} · {h.createdByEmail}</>} crumbs={[["Measurement"], ["HSC Installed", "/hsc/installed"]]}>
        <button className="btn" data-print="1">Print certificate</button>
        {h.status === "PENDING" && can(u, "hsc", "approve") && <>
          <ConfirmButton action={setInstallationStatus.bind(null, id, "REJECTED")} label="Reject" confirm="Reject this installation" reason className="btn d" />
          <ConfirmButton action={setInstallationStatus.bind(null, id, "DUPLICATE")} label="Mark duplicate" confirm="Mark as duplicate?" className="btn" />
          <ConfirmButton action={setInstallationStatus.bind(null, id, "APPROVED")} label="Approve" confirm="Approve and activate consumer for billing?" className="btn g" />
        </>}
      </PageHead>
      <div className="grid g21">
        <div className="grid" style={{ gap: 14 }}>
          <Card title="Installation" pad><KV cols={3} items={[["Scheme name", scheme?.name], ["Installed on", h.installedOn === "NEW_HSC" ? "New HSC" : "Existing HSC"], ["Contractor", h.contractor], ["Meter no.", h.meterNo], ["HSC ID", h.hscCode], ["Initial reading", qty(h.initialReading)], ["Consumer name", h.consumerName], ["Father / husband", h.fatherName], ["Contact no.", P(h.phone)], ["Address", h.address], ["Pipe ID", h.pipeId ?? "—"], ["Start node → End node", `${h.startNode ?? h.nodes ?? "—"} → ${h.endNode ?? "—"}`], ["Location", h.gps], ["Consumer", consumer ? `${consumer.code} (billing active)` : "created on approval"]]} /></Card>
          <Card title="Household details (matched by HSC ID · restricted)" pad><KV cols={3} items={[["Gender", h.gender], ["ID proof type", h.idProofType], ["ID proof no.", P(h.idProofNo)], ["No. of females", h.femaleCount], ["No. of males", h.maleCount], ["Religion", P(h.religion)], ["Caste", P(h.caste)], ["Occupation", h.occupation], ["Ration card", P(h.rationCard)], ["House category", h.houseCategory], ["Disability", P(h.disability)]]} /></Card>
          <Card title="Fittings issued"><table className="t"><tbody>{((h.fittings as { item: string; qty: number }[] | null) ?? []).map((f, i) => <tr key={i}><td>{f.item}</td><td className="num">{f.qty}</td></tr>)}</tbody></table></Card>
        </div>
        <div className="grid" style={{ gap: 14, alignContent: "start" }}>
          <Card title="Location map">{g ? <MapSvg h={260} points={[{ ...g, color: "#b91c1c", label: h.hscCode }, { lat: g.lat + 0.004, lng: g.lng + 0.005, color: "transparent" }, { lat: g.lat - 0.004, lng: g.lng - 0.005, color: "transparent" }]} /> : <div className="cb muted">No GPS</div>}</Card>
          <Card title="Meter & household images" pad><div className="grid g2">{photos.filter(Boolean).length ? photos.filter(Boolean).map((p) => <a key={p!} href={`/api/files/${p}`} target="_blank"><img src={`/api/files/${p}`} alt="" style={{ width: "100%", borderRadius: 6 }} /></a>) : <span className="muted small">No images uploaded</span>}</div></Card>
          {(h.consumerSign || h.installerSign) && <Card title="Signature" pad><div className="grid g2">{h.consumerSign && <div><small className="muted">CONSUMER</small><img src={h.consumerSign} alt="Consumer signature" style={{ border: "1px solid var(--line)", borderRadius: 6, width: "100%" }} /></div>}{h.installerSign && <div><small className="muted">INSTALLER (older record)</small><img src={h.installerSign} alt="Installer signature" style={{ border: "1px solid var(--line)", borderRadius: 6, width: "100%" }} /></div>}</div></Card>}
        </div>
      </div>
    </>
  );
}
