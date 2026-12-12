"use client";
import { ActionForm, Submit } from "@/components/forms";
import { addComment } from "../../actions";

type C = { id: string; body: string; authorEmail: string; when: string };

/** Comment thread on one MB record. Anyone who can see the record can read and add. */
export default function Comments({ entityId, rows }: { entityId: string; rows: C[] }) {
  return (
    <>
      <ul className="list cmt">
        {rows.map((c) => (
          <li key={c.id}>
            <div className="grow">
              <div className="small muted">{c.authorEmail} · {c.when}</div>
              <div>{c.body}</div>
            </div>
          </li>
        ))}
        {!rows.length && <li className="muted">No comments yet.</li>}
      </ul>
      <ActionForm action={addComment.bind(null, entityId)} className="form" footer={<div className="mf"><Submit>Add comment</Submit></div>}>
        <div className="f full"><label>New comment</label><textarea name="body" required rows={2} placeholder="Add a note for the team…" /><div className="err">This field is required</div></div>
      </ActionForm>
    </>
  );
}
