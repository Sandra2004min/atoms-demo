import { modelConfig } from "@/lib/server-env";
export const dynamic = "force-dynamic";
export function GET() {
  const { key, model } = modelConfig();
  return Response.json(
    { ready: Boolean(key), model },
    { headers: { "Cache-Control": "no-store" } },
  );
}
