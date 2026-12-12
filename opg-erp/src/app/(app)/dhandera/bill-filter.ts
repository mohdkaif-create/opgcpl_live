import { dateRange, type ListParams } from "@/components/table";

export const billFilter = (p: ListParams) => {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const st = p.f("status");
  return { ...(st === "OVERDUE" ? { status: { in: ["GENERATED", "HANDED_OVER", "PARTIALLY_PAID"] }, dueDate: { lt: today } } : st ? { status: st } : {}), ...(p.f("mode") ? { mode: p.f("mode") } : {}), ...(dateRange(p) ? { billDate: dateRange(p) } : {}),
    ...(p.q ? { OR: [{ billNo: { contains: p.q, mode: "insensitive" as const } }, { demandNo: { contains: p.q, mode: "insensitive" as const } }, { consumer: { name: { contains: p.q, mode: "insensitive" as const } } }, { consumer: { code: { contains: p.q, mode: "insensitive" as const } } }, { consumer: { meterNo: { contains: p.q } } }] } : {}) };
};

