import Link from "next/link";
export default async function Denied({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  return <div style={{ maxWidth: 520, margin: "80px auto", textAlign: "center" }} className="card cb"><h2>Access denied</h2><p className="muted">Your role does not include the permission <b>{need}</b>. Ask an administrator if you need it.</p><Link className="btn" href="/">Go to Home</Link></div>;
}
