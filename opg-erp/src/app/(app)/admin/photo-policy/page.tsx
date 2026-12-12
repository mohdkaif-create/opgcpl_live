import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { photoPolicy } from "@/lib/photo-policy";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Sec, Submit } from "@/components/forms";
import { savePhotoPolicy, saveAutoPost, saveTracking, saveMaps } from "../actions";
import { autoPostOn } from "@/lib/auto-post";
import { trackingPolicy } from "@/lib/tracking";
import { mapsPolicy } from "@/lib/maps";

export default async function PhotoPolicyPage() {
  await pagePerm("admin", "edit");
  const [p, roles, autoPost, track, maps] = await Promise.all([photoPolicy(), db.role.findMany({ orderBy: { name: "asc" }, select: { name: true } }), autoPostOn(), trackingPolicy(), mapsPolicy()]);
  return (
    <>
      <PageHead title="Automation & Policy" sub="Photo and location rules, and how far accounts run on their own" crumbs={[["Admin Control Panel", "/admin/users"]]} />
      <div className="card" style={{ maxWidth: 760 }}>
        <div className="cb">
          <ActionForm action={savePhotoPolicy} className="form c2" footer={<div className="mf"><Submit>Save policy</Submit></div>}>
            <Sec>How photos may be supplied</Sec>
            <Field name="mode" label="Photo mode" type="select" required defaultValue={p.mode} full
              options={[["LIVE_ONLY", "Live camera only — no gallery upload"], ["LIVE_OR_UPLOAD", "Live camera or upload a saved photo"], ["OFF", "No photo asked for at all"]]}
              hint="Live camera only is the strict setting: on a phone the camera opens and a saved file cannot be picked." />
            <div className="f full"><label className="small"><input type="checkbox" name="geotag" defaultChecked={p.geotag} /> Store GPS location with every photo (geotagging)</label></div>
            <Field name="minAccuracyM" label="GPS accuracy the camera requires (metres)" type="number" min={0} required defaultValue={String(p.minAccuracyM)}
              hint="The shutter stays locked until the fix is at least this good. 10 m suits field work. Setting 0 removes the lock — use it only if a site has no sky view and work is stalling." />
            <Sec>Exceptions</Sec>
            <div className="f full">
              <label>Roles allowed to upload even in live-only mode</label>
              <div className="chk-grid">
                {roles.map((r) => (
                  <label key={r.name} className={`chk ${p.uploadRoles.includes(r.name) ? "on" : ""}`}>
                    <input type="checkbox" name="uploadRoles" value={r.name} defaultChecked={p.uploadRoles.includes(r.name)} /> <span>{r.name}</span>
                  </label>
                ))}
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>Leave all unticked for no exception.</div>
            </div>
          </ActionForm>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="ch"><h3>Accounts automation</h3></div>
        <div className="cb">
          <ActionForm action={saveAutoPost} className="form" footer={<div className="mf"><Submit>Save</Submit></div>}>
            <div className="f full">
              <label className="small"><input type="checkbox" name="enabled" defaultChecked={autoPost} /> Post an RA bill to the ledger the moment it is raised</label>
              <div className="small muted" style={{ marginTop: 4 }}>
                On: approved measurement → RA bill → ledger entry, in one step, with no second click.
                Off: the bill is left as a draft and somebody posts it by hand.
                Department bills and receipts always post straight away either way.
              </div>
            </div>
          </ActionForm>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="ch"><h3>Field staff location</h3><div className="grow" /><span className="small muted">Live billing</span></div>
        <div className="cb">
          <ActionForm action={saveTracking} className="form c2" footer={<div className="mf"><Submit>Save</Submit></div>}>
            <div className="f full">
              <label className="small"><input type="checkbox" name="enabled" defaultChecked={track.enabled} /> Share the location of staff while a live-billing page is open</label>
              <div className="small muted" style={{ marginTop: 4 }}>
                Off by default. With it on, the staff member&apos;s own screen says their location is being shared — nobody is tracked silently,
                and nothing is recorded when the page is closed or they refuse location access.
              </div>
            </div>
            <Field name="everyMinutes" label="Report position every (minutes)" type="number" min={1} defaultValue={track.everyMinutes} hint="1 to 60" />
            <Field name="keepDays" label="Keep positions for (days)" type="number" min={1} defaultValue={track.keepDays} hint="Older positions are deleted automatically" />
            <div className="f full"><p className="small muted" style={{ margin: 0 }}>Who may look: only roles granted <b>Field staff location</b> at Admin → Roles &amp; Permissions. Super Admin and Admin have it already.</p></div>
          </ActionForm>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="ch"><h3>Maps</h3><div className="grow" /><span className="small muted">Fittings map &amp; field staff location</span></div>
        <div className="cb">
          <ActionForm action={saveMaps} className="form c2" footer={<div className="mf"><Submit>Save</Submit></div>}>
            <Field name="provider" label="Map provider" type="select" defaultValue={maps.provider} full
              options={[["OSM", "OpenStreetMap — free, no key needed"], ["GOOGLE", "Google Maps — needs an API key"]]}
              hint="Without a valid key the maps fall back to OpenStreetMap on their own, so nothing ever shows blank." />
            <Field name="googleKey" label="Google Maps API key" defaultValue={maps.googleKey} full
              hint="From Google Cloud Console, with Maps JavaScript API enabled. Restrict it to your own domain." />
            <Field name="style" label="Google map style" type="select" defaultValue={maps.style}
              options={[["roadmap", "Roadmap"], ["satellite", "Satellite"], ["hybrid", "Hybrid (satellite + labels)"], ["terrain", "Terrain"]]} />
            <div className="f"><p className="small muted" style={{ margin: 0 }}>Currently showing: <b>{maps.provider === "GOOGLE" ? "Google Maps" : "OpenStreetMap"}</b></p></div>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
