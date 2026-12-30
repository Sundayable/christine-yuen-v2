import { deliverInquiry, formCheck, formTest } from "./_inquiry-receipt.cjs";

function testOf(req: Request) {
  return formTest({ headers: Object.fromEntries(req.headers) });
}

export async function GET(req: Request) {
  if (!testOf(req)) return new Response(null, { status: 404 });
  return Response.json(await formCheck(process.env.RESEND_API_KEY), { headers: { "Cache-Control": "no-store" } });
}

export async function submit(req: Request, form: string, label: string, text: string, email?: string) {
  const test = testOf(req);
  const resendKey = process.env.RESEND_API_KEY;
  if (!test && [...req.headers.keys()].some(key => key.startsWith("x-form-test"))) {
    return Response.json({ error: "Invalid test" }, { status: 403 });
  }
  if (!resendKey || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")) {
    return Response.json({ error: "Delivery unavailable" }, { status: 503 });
  }
  const mail = {
    from: label + " <forms@email.sundayable.com>",
    to: "christine.yuen@gmail.com",
    subject: "[" + label + "] New inquiry",
    text,
    ...(email ? { reply_to: email } : {}),
  };
  const result = await deliverInquiry({ form, mail, resendKey, same: [text], test });
  if (!result.ok) return Response.json({ error: "Delivery failed" }, { status: 502 });
  return Response.json({ ok: true, success: true, ...(test ? { saved: result.saved, id: result.id } : {}) });
}
