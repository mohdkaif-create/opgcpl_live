import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { can, getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { exportFor } from "@/server/exports";
import "@/server/exports-extra";

export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { key } = await params;
  const q = (k: string) => req.nextUrl.searchParams.get(k) ?? "";
  const sheet = await exportFor(key, u, q);
  if (!sheet) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  if (!can(u, sheet.module, "export")) return NextResponse.json({ error: "You do not have export permission for this module" }, { status: 403 });
  if (key.startsWith("report-") && !can(u, "accounts", "view")) return NextResponse.json({ error: "Accounts reports need Accounts access" }, { status: 403 });
  const wb = new ExcelJS.Workbook(); wb.creator = "OPG ERP";
  const ws = wb.addWorksheet(sheet.name.slice(0, 31));
  ws.columns = sheet.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? Math.min(48, Math.max(12, c.header.length + 4)) }));
  ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }];
  sheet.rows.forEach((r) => ws.addRow(r));
  const buf = await wb.xlsx.writeBuffer();
  await audit(u, { action: "EXPORT", entityType: sheet.name, summary: `${sheet.rows.length} rows · ${sheet.columns.length} columns` });
  return new NextResponse(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${sheet.name}_${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.xlsx"` } });
}
