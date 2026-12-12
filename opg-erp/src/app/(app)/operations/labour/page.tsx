import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import StaffBoard from "@/components/StaffBoard";

export default async function Labour({ searchParams }: { searchParams: Promise<{ tab?: string; date?: string; month?: string; pay?: string }> }) {
  const u = await pagePerm("operations");
  return (
    <>
      <PageHead title="Labour & Teams" sub="Site labour attendance, team-wise register and wages" crumbs={[["Operations"]]}>{can(u, "staff", "create") && <Link className="btn p" href="/r/staff/new">+ Add labour / staff</Link>}</PageHead>
      <StaffBoard u={u} kind="LABOUR" base="/operations/labour" sp={await searchParams} />
    </>
  );
}
