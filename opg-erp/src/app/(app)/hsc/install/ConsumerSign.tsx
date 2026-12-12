"use client";
import { useState } from "react";
import { SignatureField } from "@/components/forms";

/**
 * Consumer signature on the installation form.
 * Installing straight after the application → the signature already given on the application is
 * carried over, nothing to sign again. Installing later → a fresh signature is taken on site.
 * No application (existing HSC) → always a fresh signature.
 */
export default function ConsumerSign({ fromApplication, applicantName }: { fromApplication: string | null; applicantName: string | null }) {
  const [fresh, setFresh] = useState(false);
  if (!fromApplication || fresh) {
    return (
      <>
        <SignatureField name="consumerSign" label="Consumer signature" />
        {fromApplication && (
          <div className="f" style={{ alignSelf: "end" }}>
            <button type="button" className="btn sm" onClick={() => setFresh(false)}>Use the application signature instead</button>
          </div>
        )}
      </>
    );
  }
  return (
    <div className="f full">
      <label>Consumer signature</label>
      <input type="hidden" name="consumerSign" value={fromApplication} />
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fromApplication} alt={`Signature of ${applicantName ?? "the applicant"}`} style={{ height: 96, border: "1px solid var(--line)", borderRadius: 8, background: "#fff", padding: 4 }} />
        <div>
          <p className="small" style={{ margin: 0 }}><b>Taken from the application</b>{applicantName ? ` — ${applicantName}` : ""}.</p>
          <p className="small muted" style={{ margin: "2px 0 8px" }}>Installing on the same visit, so the consumer does not sign again.</p>
          <button type="button" className="btn sm" onClick={() => setFresh(true)}>Installing later — take a fresh signature</button>
        </div>
      </div>
    </div>
  );
}
