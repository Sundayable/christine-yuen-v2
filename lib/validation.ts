export function fields(body: unknown): Record<string, string> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const data: Record<string, string> = Object.create(null);
  for (const [key, value] of Object.entries(body)) {
    if (typeof value !== "string" || value.length > (key === "message" ? 5000 : 300)) return null;
    data[key] = value.trim();
  }
  if (data.email && (data.email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(data.email))) return null;
  return data;
}
