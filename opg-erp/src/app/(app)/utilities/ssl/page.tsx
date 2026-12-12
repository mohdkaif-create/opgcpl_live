import { headers } from "next/headers";
import { pagePerm } from "@/lib/auth";
import { Note, PageHead, KV } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { checkSsl } from "../actions";

export default async function Ssl() {
  await pagePerm("utilities");
  const h = await headers(); const proto = h.get("x-forwarded-proto") ?? "http"; const host = h.get("host") ?? "";
  return (
    <>
      <PageHead title="SSL Management" sub="Check certificate expiry of your production domain" crumbs={[["Utilities"]]} />
      <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>This connection</h3></div><div className="cb">
        <KV items={[["Host", host], ["Protocol seen by the app", proto.toUpperCase()], ["Secure session cookie", process.env.NODE_ENV === "production" ? "Yes (production)" : "No (development)"]]} />
        {proto !== "https" && <Note>This session is not over HTTPS. In production terminate TLS at nginx/Caddy and forward <code>X-Forwarded-Proto: https</code>.</Note>}
      </div></div>
      <div className="card"><div className="ch"><h3>Check a domain certificate</h3></div><div className="cb">
        <ActionForm action={checkSsl} className="form" footer={<div style={{ marginTop: 10 }}><Submit>Check certificate</Submit></div>}><Field name="host" label="Domain" placeholder="erp.example.com" required hint="The server connects to port 443 and reads the certificate. Renewal itself is done on the server (e.g. certbot renew) — see DEPLOYMENT_GUIDE." /></ActionForm>
      </div></div>
    </>
  );
}
