import { db } from "@/lib/db";

/**
 * The provenance line under a stored photo. A live camera shot carries the fix read at the
 * moment the shutter was pressed; an uploaded file carries none, and says so plainly rather
 * than leaving the reader to assume the photo was taken on site.
 */
export default async function PhotoMeta({ fileId }: { fileId: string | null | undefined }) {
  if (!fileId) return null;
  const f = await db.fileObject.findUnique({
    where: { id: fileId },
    select: { source: true, lat: true, lng: true, accuracyM: true, capturedAt: true, createdAt: true },
  });
  if (!f) return null;

  if (f.source === "LIVE" && f.lat != null && f.lng != null) {
    const lat = Number(f.lat), lng = Number(f.lng);
    return (
      <div className="small muted" style={{ marginTop: 5 }}>
        📍 Live photo ·{" "}
        <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">
          {lat.toFixed(5)}, {lng.toFixed(5)}
        </a>
        {f.accuracyM ? ` · ±${f.accuracyM} m` : ""}
        {f.capturedAt ? ` · ${f.capturedAt.toLocaleString("en-IN")}` : ""}
      </div>
    );
  }
  if (f.source === "LIVE") return <div className="small muted" style={{ marginTop: 5 }}>📷 Live photo · no GPS fix was available</div>;
  return <div className="small muted" style={{ marginTop: 5 }}>📎 Uploaded file · no location recorded</div>;
}
