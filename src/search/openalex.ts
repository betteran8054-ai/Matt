import type { SourceRecord } from "./types.ts";

export type Fetcher = typeof fetch;

type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  authorships?: { author?: { display_name?: string | null } }[];
  primary_location?: {
    landing_page_url?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
};

/** OpenAlex는 초록을 역색인으로만 주므로 원래 문장으로 되돌린다. */
export function reconstructAbstract(
  index: Record<string, number[]> | null | undefined,
): string | null {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of positions) words[p] = word;
  }
  const text = words.filter((w) => w !== undefined).join(" ").trim();
  return text.length > 0 ? text : null;
}

export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const doi = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/^doi:/, "");
  return doi.length > 0 ? doi : null;
}

export function mapOpenAlexWork(work: OpenAlexWork, rank: number): SourceRecord | null {
  const title = (work.title ?? work.display_name ?? "").trim();
  if (!work.id || !title) return null;
  const doi = normalizeDoi(work.doi);
  return {
    db: "openalex",
    id: work.id.replace("https://openalex.org/", ""),
    doi,
    title,
    year: work.publication_year ?? null,
    authors: (work.authorships ?? [])
      .map((a) => a.author?.display_name?.trim() ?? "")
      .filter((n) => n.length > 0),
    journal: work.primary_location?.source?.display_name ?? null,
    abstract: reconstructAbstract(work.abstract_inverted_index),
    url: work.primary_location?.landing_page_url ?? (doi ? `https://doi.org/${doi}` : work.id),
    rank,
  };
}

export type OpenAlexOptions = {
  apiKey?: string;
  fetcher?: Fetcher;
};

export async function searchOpenAlex(
  query: string,
  page: number,
  perPage: number,
  { apiKey, fetcher = fetch }: OpenAlexOptions = {},
): Promise<{ records: SourceRecord[]; total: number }> {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", query);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per-page", String(perPage));
  url.searchParams.set(
    "select",
    "id,doi,title,display_name,publication_year,authorships,primary_location,abstract_inverted_index",
  );
  if (apiKey) url.searchParams.set("api_key", apiKey);

  const res = await fetcher(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`OpenAlex 응답 오류 (HTTP ${res.status})`);
  }
  const body = (await res.json()) as { meta?: { count?: number }; results?: OpenAlexWork[] };
  const offset = (page - 1) * perPage;
  const records = (body.results ?? [])
    .map((w, i) => mapOpenAlexWork(w, offset + i))
    .filter((r): r is SourceRecord => r !== null);
  return { records, total: body.meta?.count ?? records.length };
}
