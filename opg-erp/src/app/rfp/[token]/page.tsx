import { inviteByToken, markOpened } from "@/server/rfp";
import { db } from "@/lib/db";
import QuoteForm from "./QuoteForm";
import "../../globals.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submit your rates — O.P. Gupta Constructions" };

export default async function PublicRfp({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await inviteByToken(token);

  if (!inv) {
    return (
      <main className="pubwrap">
        <div className="pubcard">
          <header className="pubhead"><div className="publogo">OP</div><div><h1>Link not valid</h1><p>This rate demand is closed, or the link has been withdrawn.</p></div></header>
          <p className="pubfoot">Please contact the office for a fresh link.</p>
        </div>
      </main>
    );
  }
  await markOpened(token);

  const bizRow = await db.setting.findUnique({ where: { key: "business" } });
  const company = ((bizRow?.value ?? {}) as Record<string, string>).name ?? "O.P. Gupta Constructions Pvt. Ltd.";
  const last = inv.responses[0];
  const prior = new Map((last?.lines ?? []).map((l) => [l.lineId, Number(l.rate)]));
  const closed = inv.status === "ACCEPTED";

  return (
    <main className="pubwrap">
      <div className="pubcard" style={{ maxWidth: 820 }}>
        <header className="pubhead">
          <div className="publogo">OP</div>
          <div>
            <h1>Enter your rates</h1>
            <p>{company} · {inv.document.number} · {inv.name}</p>
          </div>
        </header>

        {closed ? (
          <p className="note">This rate demand is closed. Your rates are on record with us.</p>
        ) : (
          <QuoteForm
            token={token}
            revision={last?.revision ?? 0}
            note={last?.note ?? ""}
            validDays={last?.validDays ?? null}
            deliveryDays={last?.deliveryDays ?? null}
            lines={inv.document.lines.map((l) => ({
              id: l.id,
              name: l.description ?? "Item",
              details: l.details ?? "",
              hsn: l.hsn ?? "",
              qty: Number(l.qty),
              unit: l.unit ?? "",
              rate: prior.get(l.id) ?? null,
            }))}
          />
        )}

        <p className="pubfoot">
          This link is meant for you alone. You may revise your rates and send them again —
          each submission is recorded as a new revision and nothing earlier is lost.
        </p>
      </div>
    </main>
  );
}
