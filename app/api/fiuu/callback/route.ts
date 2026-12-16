import { after } from "next/server";
import { handleWebhook } from "@/lib/payments/http";

// Callback URL (nbcb=1): deferred and non-real-time status changes. Answers with the
// plain text "CBTOKEN:MPSTATOK". It is also sent as `callbackurl` in each payment
// request, which the spec says is used for both the callback and notification URL,
// so this route handles nbcb=2 as well (see handleWebhook).
export async function POST(request: Request) {
  return handleWebhook(request, "callback", { defer: after });
}
