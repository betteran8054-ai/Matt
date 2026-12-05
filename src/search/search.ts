import { searchKci } from "./kci.ts";
import { searchOpenAlex, type Fetcher } from "./openalex.ts";
import { ACADEMIC_DB_LABEL, type AcademicDb, type SearchPage, type SourceRecord } from "./types.ts";

/** 학술 DB마다 한 페이지에 가져오는 건수. 두 곳을 합치면 한 번에 약 20건. */
export const PER_DB_PAGE_SIZE = 10;

export type SearchConfig = {
  openAlexApiKey?: string;
  kciApiKey?: string;
  fetcher?: Fetcher;
};

type Searcher = (
  query: string,
  page: number,
  perPage: number,
) => Promise<{ records: SourceRecord[]; total: number }>;

/** OpenAlex와 KCI를 함께 검색한다. 한쪽이 실패해도 다른 쪽 결과는 돌려준다. */
export async function searchAcademicDbs(
  query: string,
  page: number,
  config: SearchConfig,
): Promise<SearchPage> {
  const searchers: [AcademicDb, Searcher][] = [
    ["openalex", (q, p, n) => searchOpenAlex(q, p, n, { apiKey: config.openAlexApiKey, fetcher: config.fetcher })],
    ["kci", (q, p, n) => searchKci(q, p, n, { apiKey: config.kciApiKey, fetcher: config.fetcher })],
  ];

  const settled = await Promise.allSettled(
    searchers.map(([, run]) => run(query, page, PER_DB_PAGE_SIZE)),
  );

  const page_: SearchPage = { lists: [], failures: [], hasMore: false };
  settled.forEach((outcome, i) => {
    const db = searchers[i][0];
    if (outcome.status === "fulfilled") {
      page_.lists.push(outcome.value.records);
      if (outcome.value.total > page * PER_DB_PAGE_SIZE) page_.hasMore = true;
    } else {
      const reason = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
      page_.failures.push({
        db,
        message: `${ACADEMIC_DB_LABEL[db]} 결과를 가져오지 못했습니다 (${reason})`,
      });
    }
  });
  return page_;
}
