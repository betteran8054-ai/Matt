"use client";

import { useState, type FormEvent } from "react";
import { formatAuthors, mergeRecords, sortResults, type SortMode } from "../search/merge.ts";
import {
  ACADEMIC_DB_LABEL,
  type SearchFailure,
  type SearchPage,
  type SearchResult,
} from "../search/types.ts";

type FindingsState =
  | { status: "loading" }
  | { status: "ok"; bullets: string[] }
  | { status: "no-basis" }
  | { status: "error"; message: string };

const SNIPPET_LENGTH = 220;

function snippet(text: string): string {
  return text.length > SNIPPET_LENGTH ? `${text.slice(0, SNIPPET_LENGTH).trimEnd()}…` : text;
}

export default function SearchPageView() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [failures, setFailures] = useState<SearchFailure[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>("relevance");
  const [findings, setFindings] = useState<Record<number, FindingsState>>({});

  async function load(q: string, nextPage: number, existing: SearchResult[]) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&page=${nextPage}`);
      const body = (await res.json()) as SearchPage & { error?: string };
      if (!res.ok) throw new Error(body.error ?? `검색 실패 (HTTP ${res.status})`);
      setResults(mergeRecords(body.lists, existing));
      setFailures(body.failures);
      setHasMore(body.hasMore);
      setPage(nextPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q || loading) return;
    setQuery(q);
    setResults([]);
    setFindings({});
    setFailures([]);
    void load(q, 1, []);
  }

  async function showFindings(result: SearchResult) {
    const current = findings[result.order];
    if (current && current.status !== "error") return;
    setFindings((f) => ({ ...f, [result.order]: { status: "loading" } }));
    try {
      const res = await fetch("/api/key-findings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ keys: result.keys, title: result.title, abstract: result.abstract }),
      });
      const body = (await res.json()) as
        | { status: "ok"; bullets: string[] }
        | { status: "no-basis" }
        | { status: "error"; message: string };
      setFindings((f) => ({ ...f, [result.order]: body }));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setFindings((f) => ({ ...f, [result.order]: { status: "error", message } }));
    }
  }

  const shown = sortResults(results, sort);

  return (
    <main>
      <h1>논문 검색</h1>
      <p className="hint">OpenAlex(해외)와 KCI(국내)를 함께 검색합니다. 결과를 누르면 핵심 발견 요약을 만듭니다.</p>

      <form onSubmit={onSubmit} className="search">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="검색어 (예: 생성형 AI 교육, large language models)"
          aria-label="검색어"
          autoFocus
        />
        <button type="submit" disabled={loading || input.trim() === ""}>
          검색
        </button>
      </form>

      {error && <p className="notice error">{error}</p>}
      {failures.map((f) => (
        <p key={f.db} className="notice">
          {f.message}
        </p>
      ))}

      {query && results.length > 0 && (
        <div className="toolbar">
          <span>
            “{query}” 검색 결과 {results.length}건
          </span>
          <label>
            정렬{" "}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
              <option value="relevance">관련도순</option>
              <option value="year">출판연도순</option>
            </select>
          </label>
        </div>
      )}

      {query && !loading && !error && results.length === 0 && <p className="empty">검색 결과가 없습니다.</p>}

      <ol className="results">
        {shown.map((r) => {
          const f = findings[r.order];
          return (
            <li key={r.order} className={f ? "open" : undefined}>
              <button type="button" className="card" onClick={() => void showFindings(r)}>
                <span className="title">{r.title}</span>
                <span className="meta">
                  {formatAuthors(r.authors)}
                  {r.journal ? ` · ${r.journal}` : ""} · {r.year ?? "출판연도 없음"}
                  {r.dbs.map((db) => (
                    <span key={db} className={`badge ${db}`}>
                      {ACADEMIC_DB_LABEL[db]}
                    </span>
                  ))}
                </span>
                <span className="abstract">{r.abstract ? snippet(r.abstract) : "초록 없음"}</span>
              </button>
              {r.url && (
                <a href={r.url} target="_blank" rel="noreferrer" className="source">
                  원문 페이지 ↗
                </a>
              )}
              {f && (
                <div className="findings">
                  <strong>핵심 발견 요약</strong>
                  {f.status === "loading" && <p>요약을 만드는 중…</p>}
                  {f.status === "no-basis" && <p>요약할 근거 없음</p>}
                  {f.status === "error" && <p className="error">{f.message} (다시 누르면 재시도)</p>}
                  {f.status === "ok" && (
                    <ul>
                      {f.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {loading && <p className="hint">검색 중…</p>}
      {hasMore && !loading && (
        <button type="button" className="more" onClick={() => void load(query, page + 1, results)}>
          더 보기
        </button>
      )}
    </main>
  );
}
