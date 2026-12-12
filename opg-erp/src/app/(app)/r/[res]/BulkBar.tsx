"use client";
/** Tick-all + "delete selected" for a master list. The ticks live in the table and join this form by id. */
export default function BulkBar({ formId, singular }: { formId: string; singular: string }) {
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${formId}"]`));
  return (
    <div className="bulkbar no-print">
      <label className="small"><input type="checkbox" onChange={(e) => boxes().forEach((b) => { b.checked = e.target.checked; })} /> Select all on this page</label>
      <button
        className="btn sm d"
        form={formId}
        onClick={(e) => {
          const n = boxes().filter((b) => b.checked).length;
          if (!n) { e.preventDefault(); alert("Tick the rows you want to delete."); return; }
          if (!confirm(`Delete ${n} ${singular.toLowerCase()}(s)? Rows already used elsewhere are kept.`)) e.preventDefault();
        }}
      >
        Delete selected
      </button>
    </div>
  );
}
