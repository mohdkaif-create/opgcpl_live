import { lookup } from "@/lib/masters";
import PublicComplaintForm from "./PublicComplaintForm";
import "../globals.css";

export const metadata = { title: "Register a complaint — O.P. Gupta Constructions" };

export default async function PublicComplaint({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const types = await lookup("COMPLAINT_TYPE");
  return (
    <main className="pubwrap">
      <div className="pubcard">
        <header className="pubhead">
          <div className="publogo">OP</div>
          <div>
            <h1>Register a complaint</h1>
            <p>O.P. Gupta Constructions · Dhandera water supply</p>
          </div>
        </header>
        <PublicComplaintForm types={types} meter={m ?? ""} />
        <p className="pubfoot">Your complaint number is sent to your mobile by SMS. Keep it for follow-up.</p>
      </div>
    </main>
  );
}
