import type { SearchResult, SourceRecord } from "./types.ts";

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** 같은 논문인지 판단하는 키들. DOI가 있으면 DOI, 없으면 제목+출판연도. */
function identity(r: { doi: string | null; title: string; year: number | null }): string {
  return r.doi ? `doi:${r.doi}` : `ty:${normalizeTitle(r.title)}|${r.year ?? "?"}`;
}

/**
 * 각 학술 DB의 결과를 관련도 순위대로 번갈아 섞고, 같은 논문은 하나의 검색 결과로 합친다.
 * `existing`은 이미 화면에 있는 검색 결과로, "더 보기" 때 중복을 막는 데 쓴다.
 * `existing`은 바꾸지 않으며, 기존 결과 뒤에 새 결과를 붙인 전체 목록을 돌려준다.
 */
export function mergeRecords(
  lists: SourceRecord[][],
  existingInput: SearchResult[] = [],
): SearchResult[] {
  const existing = existingInput.map((r) => ({ ...r, keys: [...r.keys], dbs: [...r.dbs] }));
  const interleaved: SourceRecord[] = [];
  const sorted = lists.map((l) => [...l].sort((a, b) => a.rank - b.rank));
  const longest = Math.max(0, ...sorted.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of sorted) if (list[i]) interleaved.push(list[i]);
  }

  const byIdentity = new Map<string, SearchResult>();
  const register = (result: SearchResult) => {
    byIdentity.set(identity(result), result);
    // DOI가 있는 결과도 제목+연도로 찾을 수 있게 한다 (한쪽에만 DOI가 있는 경우).
    byIdentity.set(`ty:${normalizeTitle(result.title)}|${result.year ?? "?"}`, result);
  };
  for (const r of existing) register(r);

  const fresh: SearchResult[] = [];
  let order = existing.length;
  for (const rec of interleaved) {
    const key = `${rec.db}:${rec.id}`;
    const match =
      byIdentity.get(identity(rec)) ??
      byIdentity.get(`ty:${normalizeTitle(rec.title)}|${rec.year ?? "?"}`);
    if (match) {
      if (!match.keys.includes(key)) match.keys.push(key);
      if (!match.dbs.includes(rec.db)) match.dbs.push(rec.db);
      match.doi ??= rec.doi;
      if (rec.doi && !match.keys.includes(`doi:${rec.doi}`)) match.keys.unshift(`doi:${rec.doi}`);
      match.abstract ??= rec.abstract;
      match.journal ??= rec.journal;
      match.url ??= rec.url;
      match.year ??= rec.year;
      if (match.authors.length === 0) match.authors = rec.authors;
      register(match);
      continue;
    }
    const result: SearchResult = {
      keys: rec.doi ? [`doi:${rec.doi}`, key] : [key],
      doi: rec.doi,
      title: rec.title,
      year: rec.year,
      authors: rec.authors,
      journal: rec.journal,
      abstract: rec.abstract,
      url: rec.url,
      dbs: [rec.db],
      order: order++,
    };
    register(result);
    fresh.push(result);
  }
  return [...existing, ...fresh];
}

export type SortMode = "relevance" | "year";

/** 화면 정렬. 출판연도순은 최신이 먼저, 연도가 없으면 맨 뒤. */
export function sortResults(results: SearchResult[], mode: SortMode): SearchResult[] {
  const copy = [...results];
  if (mode === "relevance") return copy.sort((a, b) => a.order - b.order);
  return copy.sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity) || a.order - b.order);
}

/** "홍길동 외 2명" */
export function formatAuthors(authors: string[]): string {
  if (authors.length === 0) return "저자 정보 없음";
  if (authors.length === 1) return authors[0];
  return `${authors[0]} 외 ${authors.length - 1}명`;
}
