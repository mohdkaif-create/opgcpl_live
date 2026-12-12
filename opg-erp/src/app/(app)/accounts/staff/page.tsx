import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import StaffBoard from "@/components/StaffBoard";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string; date?: string; month?: string; pay?: string }> }) {
  const u = await pagePerm("staff");
  return (
    <>
      <PageHead title="Staff Attendance & Payroll" sub="Mark attendance, monthly register, salary and advances — salary posts to Salaries & Wages" crumbs={[["Accounts"]]}>{can(u, "staff", "create") && <Link className="btn p" href="/r/staff/new">+ Add staff</Link>}</PageHead>
      <StaffBoard u={u} kind="STAFF" base="/accounts/staff" sp={await searchParams} />
    </>
  );
}
