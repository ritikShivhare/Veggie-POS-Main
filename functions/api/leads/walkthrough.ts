/** Public form only. No application credentials, cookies or private APIs cross this endpoint. */
const UPSTREAM = "https://aatmyam-marketing-preview.onrender.com/api/leads/walkthrough";
const MAX_BYTES = 64 * 1024;
const fields = ["fullName", "email", "phone", "restaurantName", "address", "format", "outletCount", "primaryGoal", "preferredDate", "preferredTime", "notes"];
class BodyTooLarge extends Error {}
async function boundedText(body: ReadableStream<Uint8Array> | null, maximum: number): Promise<string> {
  if (!body) return "";
  const reader = body.getReader(), decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maximum) { await reader.cancel(); throw new BodyTooLarge(); }
      text += decoder.decode(part.value, { stream: true });
    }
    return text + decoder.decode();
  } finally { reader.releaseLock(); }
}
const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

export async function onRequest({ request }: { request: Request }): Promise<Response> {
  if (request.method !== "POST") return reply({ success: false, message: "Method not allowed." }, 405);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return reply({ success: false, message: "Use the website enquiry form." }, 403);
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return reply({ success: false, message: "Expected a JSON enquiry." }, 415);
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BYTES) return reply({ success: false, message: "Enquiry is too large." }, 413);
  let data: Record<string, unknown>;
  try {
    const text = await boundedText(request.body, MAX_BYTES);
    data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid enquiry");
    for (const key of fields) if (data[key] !== undefined && typeof data[key] !== "string") throw new Error("Invalid enquiry");
    for (const key of ["fullName", "phone", "restaurantName"]) if (typeof data[key] !== "string" || !(data[key] as string).trim()) throw new Error("Missing enquiry details");
  } catch (error) { return reply({ success: false, message: error instanceof BodyTooLarge ? "Enquiry is too large." : "Please check the enquiry details." }, error instanceof BodyTooLarge ? 413 : 400); }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 70_000);
  try {
    const response = await fetch(UPSTREAM, {
      method: "POST", redirect: "manual", signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(fields.filter(key => data[key] !== undefined).map(key => [key, data[key]]))),
    });
    const result = JSON.parse(await boundedText(response.body, 128 * 1024)) as { success?: boolean; lead?: { id?: string }; isRescheduled?: boolean };
    if (!response.ok || result.success !== true || typeof result.lead?.id !== "string" || !result.lead.id.trim()) {
      const status = [400, 413, 429].includes(response.status) ? response.status : 502;
      return reply({ success: false, message: "Your request was not confirmed. Please try again." }, status);
    }
    return reply({ success: true, lead: { id: result.lead.id }, isRescheduled: result.isRescheduled === true }, 200);
  } catch { return reply({ success: false, message: "Your request was not confirmed. Please try again." }, 502); }
  finally { clearTimeout(timeout); }
}
