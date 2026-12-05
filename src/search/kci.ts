import type { SourceRecord } from "./types.ts";
import { normalizeDoi, type Fetcher } from "./openalex.ts";

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function decode(raw: string): string {
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1].trim();
  return raw
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, "")
    .trim();
}

type Element = { attrs: Record<string, string>; text: string };

/** 단순한 KCI 응답만 다루는 최소 XML 읽기. 같은 이름의 요소를 모두 찾는다. */
function elements(xml: string, tag: string): Element[] {
  const re = new RegExp(`<${tag}(\\s[^>]*)?(?:/>|>([\\s\\S]*?)</${tag}>)`, "g");
  const out: Element[] = [];
  for (const m of xml.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of (m[1] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    out.push({ attrs, text: m[2] === undefined ? "" : decode(m[2]) });
  }
  return out;
}

function first(xml: string, tag: string): string | null {
  const t = elements(xml, tag)[0]?.text;
  return t && t.length > 0 ? t : null;
}

function pickLang(els: Element[], order: string[]): string | null {
  for (const lang of order) {
    const hit = els.find((e) => e.attrs.lang === lang && e.text.length > 0);
    if (hit) return hit.text;
  }
  return els.find((e) => e.text.length > 0)?.text ?? null;
}

/** "김갑수(서울교육대학교)" → "김갑수" */
function stripAffiliation(author: string): string {
  return author.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export function parseKciXml(xml: string, offset = 0): { records: SourceRecord[]; total: number } {
  if (!xml.includes("<outputData")) {
    const message = first(xml, "message") ?? first(xml, "error") ?? xml.slice(0, 200);
    throw new Error(`KCI 응답을 읽을 수 없습니다: ${message}`);
  }
  const total = Number(first(xml, "total") ?? "0") || 0;
  const records: SourceRecord[] = [];
  const blocks = [...xml.matchAll(/<record[\s>][\s\S]*?<\/record>/g)].map((m) => m[0]);
  blocks.forEach((block, i) => {
    const article = elements(block, "articleInfo")[0];
    const id = article?.attrs["article-id"];
    const title = pickLang(elements(block, "article-title"), ["original", "english", "foreign"]);
    if (!id || !title) return;
    const year = Number(first(block, "pub-year"));
    records.push({
      db: "kci",
      id,
      doi: normalizeDoi(first(block, "doi")),
      title,
      year: Number.isFinite(year) && year > 0 ? year : null,
      authors: elements(block, "author")
        .map((a) => stripAffiliation(a.text))
        .filter((n) => n.length > 0),
      journal: first(block, "journal-name"),
      abstract: pickLang(elements(block, "abstract"), ["original", "english"]),
      url: first(block, "url"),
      rank: offset + i,
    });
  });
  return { records, total };
}

export type KciOptions = { apiKey?: string; fetcher?: Fetcher };

export async function searchKci(
  query: string,
  page: number,
  perPage: number,
  { apiKey, fetcher = fetch }: KciOptions = {},
): Promise<{ records: SourceRecord[]; total: number }> {
  if (!apiKey) {
    throw new Error("KCI 인증키(KCI_API_KEY)가 설정되지 않았습니다");
  }
  const url = new URL("https://open.kci.go.kr/po/openapi/openApiSearch.kci");
  url.searchParams.set("apiCode", "articleSearch");
  url.searchParams.set("key", apiKey);
  // KCI articleSearch는 제목(title) 검색만 지원한다.
  url.searchParams.set("title", query);
  url.searchParams.set("page", String(page));
  url.searchParams.set("displayCount", String(perPage));

  const res = await fetcher(url);
  if (!res.ok) {
    throw new Error(`KCI 응답 오류 (HTTP ${res.status})`);
  }
  return parseKciXml(await res.text(), (page - 1) * perPage);
}
