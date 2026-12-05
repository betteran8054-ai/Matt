import { searchAcademicDbs } from "../../../search/search.ts";
import { searchConfig } from "../../../server/config.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  const page = Math.max(1, Math.min(50, Number(params.get("page")) || 1));
  if (!query) {
    return Response.json({ error: "검색어를 입력해 주세요" }, { status: 400 });
  }
  const result = await searchAcademicDbs(query, page, searchConfig());
  return Response.json(result);
}
