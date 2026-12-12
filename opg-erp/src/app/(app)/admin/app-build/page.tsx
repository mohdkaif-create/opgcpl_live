import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { appRelease, bundledApk } from "@/lib/app-release";
import { PageHead } from "@/components/ui";
import { Field } from "@/components/forms";
import CopyLink from "./CopyLink";

export const dynamic = "force-dynamic";

const mb = (b: number) => (!b ? "—" : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

export default async function AppBuild() {
  await pagePerm("admin", "edit");
  const rel = await appRelease();
  const bundled = bundledApk();
  // What /api/app/download hands out right now: the published build, else the one shipped with the source.
  const live = rel ? { version: rel.version, size: rel.size, source: "Published from this page" } : bundled ? { version: bundled.version, size: bundled.size, source: "Ready-made build included with the software" } : null;
  return (
    <>
      <PageHead title="Android App" sub="Publish the APK staff download and install on their phones" crumbs={[["Admin Control Panel", "/admin/users"]]}>
        {live && <a className="btn p" href="/api/app/download">⬇ Download APK</a>}
        <Link className="btn" href="/download" target="_blank">Open download page</Link>
      </PageHead>

      <div className="note" style={{ marginBottom: 12 }}>
        The app is a shell around this website, so <b>every change made here is in the app the next time it is opened</b> —
        no new APK, nothing for staff to reinstall. Upload a fresh APK only when the app&apos;s name, icon or permissions change.
        On first launch the app asks for the server address — enter this site&apos;s <b>https://</b> address.
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="ch"><h3>Current download</h3></div>
          <div className="tw"><table className="t"><tbody>
            <tr><td>Version</td><td><b>{live?.version ?? "— none available —"}</b></td></tr>
            <tr><td>Size</td><td>{mb(live?.size ?? 0)}</td></tr>
            <tr><td>Source</td><td className="small">{live?.source ?? "—"}</td></tr>
            {rel && <tr><td>Published</td><td>{rel.at ? new Date(rel.at).toLocaleString("en-IN") : "—"}</td></tr>}
            {rel?.notes && <tr><td>Notes</td><td className="small">{rel.notes}</td></tr>}
            <tr><td>Download link</td><td><CopyLink path="/download" /></td></tr>
          </tbody></table></div>
          <div className="cb">
            {live
              ? <a className="btn p" href="/api/app/download" style={{ width: "100%", justifyContent: "center" }}>⬇ Download APK ({live.version})</a>
              : <div className="small muted">No APK found — upload one on the right.</div>}
            <p className="small muted" style={{ margin: "8px 0 0" }}>Send staff the download link (WhatsApp is fine). It opens without signing in, and is also linked from the sign-in page.</p>
          </div>
        </div>

        <div className="card">
          <div className="ch"><h3>Publish a new build</h3></div>
          <div className="cb">
            <p className="small muted" style={{ marginTop: 0 }}>Optional. Only needed for a rebuilt APK — it then replaces the included one.</p>
            <form className="form" method="post" action="/api/app/upload" encType="multipart/form-data">
              <Field name="version" label="Version" required placeholder="1.1" hint="What staff see on the download page" full />
              <div className="f full"><label>APK file <span className="req">*</span></label><input className="input" type="file" name="apk" accept=".apk,application/vnd.android.package-archive" required /><div className="small muted" style={{ marginTop: 3 }}>Up to 150 MB.</div></div>
              <Field name="notes" label="What changed" type="textarea" placeholder="Optional — shown on the download page" full />
              <div className="mf"><button className="btn p">Publish</button></div>
            </form>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="ch"><h3>Rebuilding the APK (only if needed)</h3></div>
        <div className="cb">
          <ol className="small" style={{ paddingLeft: 18, lineHeight: 1.8, margin: 0 }}>
            <li>The ready-made APK in the <code>android/</code> folder already works for any server — the address is entered in the app.</li>
            <li>To change the app&apos;s name, icon or permissions: on a Linux machine, in the <b>android/</b> folder, install the tools listed in <code>android/README.md</code> and run <code>./build.sh</code>.</li>
            <li>The new APK lands in <code>android/out/</code>. Upload it above with a higher version number.</li>
          </ol>
        </div>
      </div>
    </>
  );
}
