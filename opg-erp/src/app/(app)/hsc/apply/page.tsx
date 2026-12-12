import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { PageHead } from "@/components/ui";
import IdProofPicker from "./IdProofPicker";
import { ActionForm, Field, GpsField, Sec, SignatureField, Submit } from "@/components/forms";
import { applyHsc } from "../actions";

export default async function ApplyHsc() {
  const u = await pagePerm("hsc", "create");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const zones = await db.zone.findMany({ where: { schemeId: { in: schemes.map((s) => s.id) } }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHead title="Apply for HSC" sub="Connection application form — house service connection / water supply" crumbs={[["Measurement"]]}><a className="btn" href="/hsc/applications">View applications</a></PageHead>
      <div className="card cb">
        <ActionForm action={applyHsc} encType className="form c3" footer={<div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><Submit>Submit application</Submit></div>}>
          <Sec>Applicant</Sec>
          <Field name="applicantName" label="Applicant name" required /><Field name="fatherName" label="Father / husband name" required /><Field name="phone" label="Mobile number" type="tel" required maxLength={10} digitsOnly hint="10 digits, numbers only" />
          <Field name="email" label="Email" type="email" /><Field name="gender" label="Gender" type="select" options={["Male", "Female", "Other"]} />
          <Sec>Address (location)</Sec>
          <Field name="address" label="House no. / address" required full />
          <Field name="schemeId" label="Scheme" type="select" required options={schemes.map((s) => [s.id, s.name])} />
          <Field name="zone" label="Zone / ward" type="select" options={[...new Set(zones.map((z) => z.name))]} />
          <Field name="landmark" label="Landmark" /><GpsField required />
          <Sec>Household details</Sec>
          <Field name="maleCount" label="Number of male members" type="number" required min={0} /><Field name="femaleCount" label="Number of female members" type="number" required min={0} />
          <Field name="religion" label="Religion" type="select" options={["Hindu", "Muslim", "Sikh", "Christian", "Jain", "Buddhist", "Other", "Prefer not to say"]} />
          <Field name="caste" label="Caste category" type="select" options={["General", "OBC", "SC", "ST", "Prefer not to say"]} />
          <Field name="occupation" label="Occupation" type="select" options={["Self employed", "Service", "Business", "Labour", "Farmer", "Other"]} />
          <Field name="rationCard" label="Ration card type" type="select" options={["APL", "BPL", "AAY", "None"]} />
          <Field name="houseCategory" label="House category" type="select" options={["Pucca", "Semi-pucca", "Kutcha"]} />
          <Field name="disability" label="Disability in household" type="select" options={["No", "Yes"]} />
          <Sec>Connection</Sec>
          <Sec>Documents</Sec>
          <IdProofPicker />
          <Field name="idProofNo" label="ID proof number" required />
          <Field name="idDoc" label="ID proof (upload)" type="file" /><Field name="addressDoc" label="Address proof (upload)" type="file" /><Field name="photo" label="Applicant photo" type="photo" />
          <Sec>Declaration</Sec>
          <div className="full f"><label className="small"><input type="checkbox" name="consent" /> I confirm the details are correct and consent to their use for the water connection.</label><div className="err">Required</div></div>
          <SignatureField name="signature" label="Applicant signature" />
          <div className="full note">Religion, caste, disability, ration card and ID details are restricted personal data — visible only to roles with “View personal data”; exports mask them for other users.</div>
        </ActionForm>
      </div>
    </>
  );
}
