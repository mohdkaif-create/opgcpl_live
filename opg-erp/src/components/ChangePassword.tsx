import { ActionForm, Field, Submit } from "@/components/forms";
import { changePassword } from "@/app/(app)/profile/actions";

export default function ChangePassword({ forced }: { forced?: boolean }) {
  return (
    <div className="card" style={{ maxWidth: 460, margin: forced ? "40px auto" : undefined }}><div className="ch"><h3>Change password</h3></div><div className="cb">
      {forced && <div className="note i">Your password was reset by an administrator. Set a new password to continue.</div>}
      <ActionForm action={changePassword} className="form" footer={<div style={{ marginTop: 10 }}><Submit>Change password</Submit></div>}>
        <Field name="current" label={forced ? "Temporary password" : "Current password"} type="password" required />
        <Field name="next" label="New password" type="password" required hint="8+ characters, upper & lower case and a number" />
        <Field name="again" label="Confirm new password" type="password" required />
      </ActionForm>
    </div></div>
  );
}
