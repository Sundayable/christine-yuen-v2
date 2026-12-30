import { NextResponse } from "next/server";
import { postToSheets, sendLeadToSundayable } from "@/lib/sundayable";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const { name, email, phone, message } = body as Record<string, string>;
  // The home page form asks for an email address and has no phone field.
  if (!name || !message || !(phone || email)) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }

  const source = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://vancityhouses.com"}/contact`;
  const notes = [message, `Source: ${source}`].filter(Boolean).join("\n\n");

  // Tell the visitor the truth: success only when one destination took the
  // inquiry. Otherwise the form shows its error text with the phone number.
  const results: Promise<boolean>[] = [
    sendLeadToSundayable({ name, email, phone, notes }).then((r) => r.ok),
  ];

  const webhookUrl = process.env.CONTACT_SHEETS_WEBHOOK_URL;
  if (webhookUrl) {
    const payload = { timestamp: new Date().toISOString(), name, email, phone, message, source };
    results.push(postToSheets(webhookUrl, payload));
  }

  if (!(await Promise.all(results)).some(Boolean)) {
    console.error("[contact] inquiry not delivered: no destination accepted it");
    return NextResponse.json({ error: "not delivered" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
