import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as contact } from "@/app/api/contact/route";
import { POST as estimate } from "@/app/api/estimate/route";

const post = (body: unknown) =>
  new Request("https://example.com/api", { method: "POST", body: JSON.stringify(body) });
const inquiry = { name: "TEST", email: "test@example.com", phone: "604-555-0142", message: "TEST" };
const request = { ...inquiry, propertyType: "condo", neighborhood: "richmond", sqft: "900", condition: "move-in-ready" };

describe("form routes report the real delivery result", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("SITE_INQUIRY_TOKEN", "x".repeat(40));
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([["contact", contact, inquiry], ["estimate", estimate, request]] as const)(
    "%s: 502 when the only destination is gone, 200 when it accepts",
    async (_name, route, body) => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("Application not found", { status: 404 })));
      expect((await route(post(body))).status).toBe(502);
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ok:true,id:"accepted-1234"}), { status: 201 })));
      expect((await route(post(body))).status).toBe(200);
    },
  );

  it("contact: takes the home page form, which has no phone, and rejects an empty body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ok:true,id:"accepted-1234"}), { status: 200 })));
    const { phone: _phone, ...home } = inquiry;
    expect((await contact(post(home))).status).toBe(200);
    const empty = await contact(post({}));
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ error: "missing fields" });
  });

  it("never sends a failed test authentication to the normal recipient", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const req = post(inquiry);
    req.headers.set("x-form-test", "invalid");
    expect((await contact(req)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
});
