import { pagePerm } from "@/lib/auth";
import GstAddon from "@/components/GstAddon";

export default async function Page() {
  await pagePerm("accounts");
  return <GstAddon kind="einvoice" />;
}
