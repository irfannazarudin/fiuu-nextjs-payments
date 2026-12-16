import { after } from "next/server";
import { handleWebhook } from "@/lib/payments/http";

// Notification URL (nbcb=2): server-to-server, real time. This is the source of truth
// for order status. Set it in the merchant portal under Transactions -> Settings.
export async function POST(request: Request) {
  return handleWebhook(request, "notify", { defer: after });
}
