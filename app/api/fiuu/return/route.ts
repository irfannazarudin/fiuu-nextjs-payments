import { after } from "next/server";
import { handleReturn } from "@/lib/payments/http";

// FIUU redirects the buyer back here with an HTTP POST (the only method it uses).
export async function POST(request: Request) {
  return handleReturn(request, { defer: after });
}
