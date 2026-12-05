import { getKeyFindings } from "../../../summary/summarize.ts";
import { anthropicApiKey, keyFindingsStore } from "../../../server/config.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    keys?: unknown;
    title?: unknown;
    abstract?: unknown;
  } | null;

  const keys = Array.isArray(body?.keys)
    ? body.keys.filter((k): k is string => typeof k === "string" && k.length > 0).slice(0, 10)
    : [];
  if (keys.length === 0 || typeof body?.title !== "string") {
    return Response.json({ status: "error", message: "잘못된 요청입니다" }, { status: 400 });
  }
  const abstract = typeof body.abstract === "string" ? body.abstract : null;

  try {
    const findings = await getKeyFindings(
      { keys, title: body.title, abstract },
      { apiKey: anthropicApiKey(), store: keyFindingsStore() },
    );
    return Response.json(findings);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ status: "error", message }, { status: 502 });
  }
}
