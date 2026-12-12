import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { IMPORT_COLUMNS, type ImportKind } from "@/server/imports";
export async function GET(_r: Request, { params }: { params: Promise<{ kind: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { kind } = await params; const cols = IMPORT_COLUMNS[kind.toUpperCase() as ImportKind];
  if (!cols) return NextResponse.json({ error: "Unknown template" }, { status: 404 });
  return new NextResponse("﻿" + cols.join(",") + "\n", { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${kind}_template.csv"` } });
}
