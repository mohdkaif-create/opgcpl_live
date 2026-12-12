import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ActionForm, Field, Submit } from "@/components/forms";
import { loginAction } from "./actions";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <section className="login">
      <div className="bs">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span className="logo" style={{ padding: 0, border: 0 }}><span className="mk">OP</span></span><b>O.P. Gupta Constructions Pvt. Ltd.</b></div>
        <div><h1>OPG Working Panel</h1><p>Project Work &amp; Data Control — Measurement, Survey, Dhandera Work, Accounts and Admin Control Panel on one platform.</p></div>
        <small style={{ color: "#94a3b8" }}>Built by CrudStudio</small>
      </div>
      <div className="fs">
        <div style={{ width: "100%", maxWidth: 380 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 22 }}>Sign in</h2>
          <p className="muted" style={{ margin: "0 0 20px" }}>Use your OPG account to continue.</p>
          <ActionForm action={loginAction} className="" footer={<div style={{ marginTop: 16 }}><Submit className="btn p" >Sign in</Submit></div>}>
            <div style={{ display: "grid", gap: 12 }}>
              <Field name="email" label="Email" type="email" required />
              <Field name="password" label="Password" type="password" required />
            </div>
          </ActionForm>
          <p className="small muted" style={{ marginTop: 16 }}>5 wrong attempts lock the account for 15 minutes. Forgot your password? Ask the administrator to reset it.</p>
          <a className="btn" href="/download" style={{ marginTop: 6, width: "100%", justifyContent: "center" }}>📱 Install the Android app</a>
        </div>
      </div>
    </section>
  );
}
