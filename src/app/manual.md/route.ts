import { loadManual } from "@/lib/manual";

export const dynamic = "force-static";

export function GET() {
  return new Response(loadManual(), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
