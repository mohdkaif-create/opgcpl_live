import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { D, round2 } from "@/lib/money";

/** 32 hex characters. The link is the only thing guarding the form, so the token must be long
 *  enough that guessing one is hopeless, and it is never derived from the party or the RFP. */
const newToken = () => randomBytes(16).toString("hex");

export type InvitePerson = { partyId?: string | null; name: string; mobile: string };

/** Adds the invited parties to an RFP. Each gets its own token, so one party's link can be
 *  withdrawn without touching the others. */
export async function addInvites(documentId: string, people: InvitePerson[], userId?: string) {
  const rows = people
    .filter((p) => p.name.trim() && p.mobile.trim())
    .map((p) => ({
      documentId,
      partyId: p.partyId || null,
      name: p.name.trim(),
      mobile: p.mobile.replace(/[^0-9+]/g, ""),
      token: newToken(),
      createdById: userId ?? null,
    }));
  if (!rows.length) return 0;
  await db.rfpInvite.createMany({ data: rows });
  return rows.length;
}

/** A mobile number as wa.me wants it: digits only, with India's country code when none is given. */
export function waNumber(mobile: string) {
  const d = mobile.replace(/[^0-9]/g, "");
  if (d.length === 10) return `91${d}`;
  return d.replace(/^0+/, "");
}

export function inviteMessage(opts: { rfpNo: string; name: string; link: string; company: string }) {
  return [
    `Dear ${opts.name},`,
    "",
    `Rate demand ${opts.rfpNo} from ${opts.company.replace(/\.$/, "")}.`,
    "Open the link below, enter your rate against each item and submit.",
    "",
    opts.link,
    "",
    "This link is meant for you alone — please do not forward it.",
  ].join("\n");
}

/** Everything the public page needs, found by token alone. Returns null for an unknown or
 *  withdrawn token so the page can say "link no longer valid" without leaking whether it existed. */
export async function inviteByToken(token: string) {
  const inv = await db.rfpInvite.findUnique({
    where: { token },
    include: {
      document: { include: { lines: { orderBy: { position: "asc" } } } },
      responses: { include: { lines: true }, orderBy: { revision: "desc" } },
    },
  });
  if (!inv || inv.status === "CANCELLED") return null;
  return inv;
}

export async function markOpened(token: string) {
  await db.rfpInvite.updateMany({
    where: { token, openedAt: null },
    data: { openedAt: new Date(), status: "OPENED" },
  });
}

export type QuoteLineInput = { lineId: string; rate: number; remark?: string };

/** A second submission from the same party is a new revision, never an overwrite — the whole
 *  negotiation has to stay readable after the PO is cut. */
export async function submitQuote(
  token: string,
  input: { lines: QuoteLineInput[]; note?: string; validDays?: number; deliveryDays?: number },
) {
  return db.$transaction(async (tx) => {
    const inv = await tx.rfpInvite.findUnique({
      where: { token },
      include: { document: { include: { lines: { orderBy: { position: "asc" } } } } },
    });
    if (!inv || inv.status === "CANCELLED") throw new Error("This link is no longer valid");
    if (inv.status === "ACCEPTED") throw new Error("This rate demand is already closed");

    const valid = new Set(inv.document.lines.map((l) => l.id));
    const lines = input.lines.filter((l) => valid.has(l.lineId) && Number.isFinite(l.rate) && l.rate >= 0);
    if (!lines.length) throw new Error("Please enter a rate against at least one item");

    const qty = new Map(inv.document.lines.map((l) => [l.id, l.qty]));
    const total = lines.reduce((s, l) => s.add(D(qty.get(l.lineId) ?? 0).mul(l.rate)), D(0));

    const last = await tx.rfpResponse.findFirst({ where: { inviteId: inv.id }, orderBy: { revision: "desc" } });
    const res = await tx.rfpResponse.create({
      data: {
        inviteId: inv.id,
        revision: (last?.revision ?? 0) + 1,
        note: input.note?.slice(0, 1000) || null,
        validDays: input.validDays ?? null,
        deliveryDays: input.deliveryDays ?? null,
        total: round2(total),
        lines: { create: lines.map((l) => ({ lineId: l.lineId, rate: l.rate, remark: l.remark?.slice(0, 300) || null })) },
      },
    });
    await tx.rfpInvite.update({ where: { id: inv.id }, data: { status: "SUBMITTED" } });
    return { revision: res.revision, total: round2(total) };
  });
}

/** The comparison behind the negotiation: every invited party, their latest rate per item, and
 *  who is cheapest on each line. */
export async function comparison(documentId: string) {
  const doc = await db.document.findUniqueOrThrow({ where: { id: documentId }, include: { lines: { orderBy: { position: "asc" } } } });
  const invites = await db.rfpInvite.findMany({
    where: { documentId },
    include: { responses: { include: { lines: true }, orderBy: { revision: "desc" } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], // invites added together share a timestamp — id keeps the column order stable
  });

  const cols = invites.map((inv) => {
    const latest = inv.responses[0];
    const rate = new Map((latest?.lines ?? []).map((l) => [l.lineId, Number(l.rate)]));
    return { invite: inv, latest, rate, revisions: inv.responses.length };
  });

  const rows = doc.lines.map((l) => {
    const quoted = cols.map((c) => c.rate.get(l.id)).filter((r): r is number => r != null);
    const best = quoted.length ? Math.min(...quoted) : null;
    return { line: l, best, cells: cols.map((c) => c.rate.get(l.id) ?? null) };
  });

  const totals = cols.map((c) => (c.latest ? Number(c.latest.total) : null));
  const bestTotal = totals.filter((t): t is number => t != null);
  return { doc, cols, rows, totals, bestTotal: bestTotal.length ? Math.min(...bestTotal) : null };
}
