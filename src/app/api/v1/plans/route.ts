import { AVAILABLE_OWNER_PLANS } from "@/data/owner/workspace";

export async function GET() {
  return Response.json({
    items: AVAILABLE_OWNER_PLANS,
    total: AVAILABLE_OWNER_PLANS.length,
  });
}
