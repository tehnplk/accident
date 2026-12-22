import { NextRequest } from "next/server";
import { handlers } from "@/authConfig";

/** The redirect URI registered at the SSO. Auth.js only answers on its own path. */
export function GET(request: NextRequest) {
  const url = new URL(request.url);
  url.pathname = "/api/auth/callback/plkhealth";
  return handlers.GET(new NextRequest(url, request));
}
