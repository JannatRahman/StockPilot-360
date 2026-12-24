export function GET() {
  return Response.json({ status: "ok", service: "stockpilot-360", version: "v1" });
}
