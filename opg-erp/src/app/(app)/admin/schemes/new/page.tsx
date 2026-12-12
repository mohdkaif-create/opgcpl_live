import { pagePerm } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import SchemeForm from "../SchemeForm";

export default async function NewScheme() {
  await pagePerm("admin", "create");
  return (<><PageHead title="Add New Scheme / Project" sub="After creating, assign users and upload BOQ / design masters" crumbs={[["Admin Control Panel"], ["Scheme Data Management", "/admin/schemes"]]} /><div className="card cb"><SchemeForm s={null} /></div></>);
}
