import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import * as XLSX from "xlsx";
import { RESOURCES } from "@/server/resources";

/** Sample CSV for one master: the header row the upload expects, plus one example row. */
export async function GET(_req: Request, { params }: { params: Promise<{ res: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { res } = await params;
  const r = RESOURCES[res];
  if (!r) return NextResponse.json({ error: "Unknown master" }, { status: 404 });

  // The BOQ sample is the department's own layout, not ours: an .xlsx whose header sits where a
  // tender sheet puts it, with a heading row and two items under it so the two-level numbering is
  // obvious. A client can equally upload the tender file untouched.
  if (res === "boq") return boqTemplate();

  const cols = r.fields.filter((f) => !f.computed && f.name !== "schemeId");
  const example = (f: (typeof cols)[number]) => {
    if (f.options?.length) { const o = f.options[0]; return Array.isArray(o) ? o[1] : o; }
    if (f.type === "number") return "0";
    if (f.type === "date") return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    if (f.type === "checkbox") return "Yes";
    if (f.type === "email") return "name@example.com";
    if (f.type === "tel") return "9876543210";
    return `Sample ${f.label.toLowerCase()}`;
  };
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = cols.map((f) => esc(f.label + (f.required ? " *" : "")));
  const sample = cols.map((f) => esc(String(example(f))));
  const csv = "﻿" + [header.join(","), sample.join(",")].join("\r\n") + "\r\n";

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${res}-sample.csv"`,
      "Cache-Control": "no-store",
    },
  });
}


function boqTemplate() {
  const rows: (string | number)[][] = [
    ["Item Rate BoQ"],
    ["Tender Inviting Authority:", ""],
    ["Name of Work:", ""],
    ["Contract No:", ""],
    [],
    ["PRICE SCHEDULE — fill the white cells only. A heading row carries no quantity or unit."],
    [],
    ["Sl. No.", "Item Description", "Item Code / Make", "Quantity", "Units", "Estimated Rate"],
    [1, "Earthwork and excavation", "", "", "", ""],
    ["1.01", "Excavation in soil mixed with boulders and bajri", "EX-001", 4586.46, "m³", 310],
    ["1.02", "Excavation in medium rock, big boulders", "EX-002", 5.25, "m³", 540],
    [2, "Pipe laying", "", "", "", ""],
    ["2.01", "Providing and laying D.I. K-9 200 mm dia", "DI-200", 35, "RM", 2850],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 10 }, { wch: 62 }, { wch: 18 }, { wch: 12 }, { wch: 8 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "BoQ1");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="boq-sample.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
