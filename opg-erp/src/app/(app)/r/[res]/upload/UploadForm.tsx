"use client";
import { ActionForm, Field, Submit } from "@/components/forms";
import { uploadResourceRows } from "../../actions";

export default function UploadForm({ res, schemes, needsScheme }: { res: string; schemes: { id: string; name: string }[]; needsScheme: boolean }) {
  return (
    <div className="card">
      <div className="ch"><h3>Upload file</h3></div>
      <div className="cb">
        <ActionForm action={uploadResourceRows.bind(null, res)} className="form" encType footer={<div className="mf"><Submit>Upload rows</Submit></div>}>
          {needsScheme && <Field name="schemeId" label="Scheme these rows belong to" type="select" required options={schemes.map((s) => [s.id, s.name])} full />}
          <div className="f full"><label>CSV or Excel file <span className="req">*</span></label><input className="input" type="file" name="file" accept=".csv,.xlsx,.xls" required /><div className="small muted" style={{ marginTop: 3 }}>{res === "boq"
            ? "Either sheet works: the department's own tender BOQ exactly as it came (.xls included), or the plain template. The header is found wherever it sits and the rows above it are ignored."
            : "The first row must be the header row from the sample."}</div></div>
        </ActionForm>
      </div>
    </div>
  );
}
