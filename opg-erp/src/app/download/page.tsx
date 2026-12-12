import { appRelease, bundledApk } from "@/lib/app-release";
import "../globals.css";

// Reads the published build from the database on every request.
export const dynamic = "force-dynamic";

export const metadata = { title: "Install the app — O.P. Gupta Constructions ERP" };

const mb = (b: number) => (!b ? "" : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

export default async function Download() {
  const published = await appRelease();
  const b = published ? null : bundledApk();
  // The published build, else the APK shipped with the source.
  const rel = published ?? (b ? { version: b.version, size: b.size, at: "", notes: "" } : null);
  return (
    <main className="pubwrap">
      <div className="pubcard">
        <header className="pubhead">
          <div className="publogo">OP</div>
          <div>
            <h1>OPG ERP — Android app</h1>
            <p>O.P. Gupta Constructions Pvt. Ltd.</p>
          </div>
        </header>

        {rel ? (
          <>
            <p className="small" style={{ marginTop: 0 }}>Version <b>{rel.version}</b>{rel.size ? ` · ${mb(rel.size)}` : ""}{rel.at ? ` · ${new Date(rel.at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` : ""}</p>
            {rel.notes && <p className="small muted">{rel.notes}</p>}
            <a className="btn p pubsubmit" href="/api/app/download" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>Download APK</a>
          </>
        ) : (
          <div className="pubmsg">No app build has been uploaded yet. Ask the office to publish one from Admin → Android App.</div>
        )}

        <h3 style={{ fontSize: 15, marginTop: 22, marginBottom: 6 }}>How to install</h3>
        <ol className="small" style={{ paddingLeft: 18, lineHeight: 1.7, margin: 0 }}>
          <li>Tap <b>Download APK</b> above.</li>
          <li>Chrome will warn that the file may be harmful — this is normal for an app that is not from the Play Store. Tap <b>Download anyway</b>.</li>
          <li>Open the downloaded file. Android asks to allow installing from this source — tap <b>Settings → Allow from this source</b>, then go back.</li>
          <li>Tap <b>Install</b>, then <b>Open</b>.</li>
          <li>Sign in with the email and password the office gave you.</li>
          <li>Allow <b>camera</b> and <b>location</b> when asked — meter photos and field location need them.</li>
        </ol>

        <h3 style={{ fontSize: 15, marginTop: 20, marginBottom: 6 }}>Updates</h3>
        <p className="small muted" style={{ margin: 0 }}>
          The app shows the live system, so any change made in the ERP appears the next time you open it.
          You do not need to reinstall. A fresh APK is only needed if the office says so.
        </p>

        <p className="pubfoot">Trouble installing? Call the office.</p>
      </div>
    </main>
  );
}
