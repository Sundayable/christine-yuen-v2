import { NextResponse } from "next/server";
import { submit } from "@/lib/inquiry";
import { fields } from "@/lib/validation";
export { GET } from "@/lib/inquiry";

export async function POST(req: Request) {
  const body = fields(await req.json().catch(() => null));
  if (!body?.name || !body.message || !(body.phone || body.email)) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }
  const { name, email, phone, message } = body;
  const source = body.source === "home" ? "/" : "/contact";
  const text = [
    "Name: " + name, "Email: " + (email || ""), "Phone: " + (phone || ""),
    "Source: https://vancityhouses.com" + source, "", message,
  ].join("\n");
  return submit(req, "vancity-contact", "Vancity Houses", text, email);
}
