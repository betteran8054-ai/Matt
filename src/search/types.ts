/** 학술 DB 이름. CONTEXT.md의 "학술 DB" 참고. */
export type AcademicDb = "openalex" | "kci";

export const ACADEMIC_DB_LABEL: Record<AcademicDb, string> = {
  openalex: "OpenAlex",
  kci: "KCI",
};

/** 학술 DB 하나가 돌려준 논문 한 건. 합치기 전 상태. */
export type SourceRecord = {
  db: AcademicDb;
  /** 학술 DB 안에서의 식별자 (OpenAlex W…, KCI ART…) */
  id: string;
  /** 소문자, "https://doi.org/" 접두사 없음 */
  doi: string | null;
  title: string;
  year: number | null;
  authors: string[];
  journal: string | null;
  abstract: string | null;
  url: string | null;
  /** 해당 학술 DB 결과 안에서의 순위 (0부터) */
  rank: number;
};

/** CONTEXT.md의 "검색 결과": 여러 학술 DB에서 온 같은 논문을 하나로 합친 것. */
export type SearchResult = {
  /** 이 논문을 가리키는 모든 키. 예: ["doi:10.1/x", "openalex:W1", "kci:ART1"] */
  keys: string[];
  doi: string | null;
  title: string;
  year: number | null;
  authors: string[];
  journal: string | null;
  abstract: string | null;
  url: string | null;
  dbs: AcademicDb[];
  /** 관련도 순서(번갈아 섞기)에서의 위치 */
  order: number;
};

export type SearchFailure = { db: AcademicDb; message: string };

/** 서버가 한 페이지 검색에 대해 돌려주는 것. 합치기는 화면 쪽에서 mergeRecords로 한다. */
export type SearchPage = {
  lists: SourceRecord[][];
  failures: SearchFailure[];
  hasMore: boolean;
};
