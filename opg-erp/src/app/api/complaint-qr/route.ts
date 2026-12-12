import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth";

/** PNG QR code pointing at the public complaint form. Print it, or send it on WhatsApp. */
export async function GET(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const url = new URL(req.url);
  const target = `${url.origin}/complaint`;
  const png = await QRCode.toBuffer(target, { width: 900, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0f2a4a", light: "#ffffff" } });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `${url.searchParams.get("dl") ? "attachment" : "inline"}; filename="ddra-complaint-qr.png"`,
      "Cache-Control": "no-store",
    },
  });
}
