import { test } from "node:test";
import assert from "node:assert/strict";
import { mapOpenAlexWork, reconstructAbstract } from "./openalex.ts";
import { parseKciXml } from "./kci.ts";
import { formatAuthors, mergeRecords, sortResults } from "./merge.ts";
import { searchAcademicDbs } from "./search.ts";
import type { SourceRecord } from "./types.ts";

const KCI_XML = `<?xml version="1.0" encoding="UTF-8"?>
<MetaData>
  <inputData><apiCode>articleSearch</apiCode></inputData>
  <outputData>
    <result><total>25</total></result>
    <record>
      <journalInfo>
        <journal-name>컴퓨터교육학회논문지</journal-name>
        <pub-year>2004</pub-year>
      </journalInfo>
      <articleInfo article-id="ART001143784">
        <title-group>
          <article-title lang="original"><![CDATA[초등학교 컴퓨터 교과서에 나온 컴퓨터 용어 분석]]></article-title>
          <article-title lang="english"><![CDATA[An Analysis of Computer Terms]]></article-title>
        </title-group>
        <author-group>
          <author english="KIM KAP SU">김갑수(서울교육대학교)</author>
          <author>이순영(인천계산초등학교)</author>
        </author-group>
        <abstract-group>
          <abstract lang="original"><![CDATA[국문 초록 & 내용]]></abstract>
          <abstract lang="english"><![CDATA[English abstract]]></abstract>
        </abstract-group>
        <doi>10.1234/ABC</doi><uci />
        <url><![CDATA[https://www.kci.go.kr/x?artiId=ART001143784]]></url>
      </articleInfo>
    </record>
    <record>
      <journalInfo><journal-name>다른 학술지</journal-name><pub-year>2020</pub-year></journalInfo>
      <articleInfo article-id="ART2">
        <title-group><article-title lang="english">English only title</article-title></title-group>
        <author-group><author>홍길동</author></author-group>
        <abstract-group />
        <doi /><uci />
      </articleInfo>
    </record>
  </outputData>
</MetaData>`;

function rec(partial: Partial<SourceRecord> & Pick<SourceRecord, "db" | "id" | "rank">): SourceRecord {
  return {
    doi: null,
    title: `title ${partial.id}`,
    year: 2020,
    authors: [],
    journal: null,
    abstract: null,
    url: null,
    ...partial,
  };
}

test("OpenAlex 역색인 초록을 문장으로 되돌린다", () => {
  assert.equal(reconstructAbstract({ world: [1], hello: [0], again: [2] }), "hello world again");
  assert.equal(reconstructAbstract(null), null);
});

test("OpenAlex 작업을 SourceRecord로 바꾼다", () => {
  const r = mapOpenAlexWork(
    {
      id: "https://openalex.org/W1",
      doi: "https://doi.org/10.1234/ABC",
      title: "A paper",
      publication_year: 2021,
      authorships: [{ author: { display_name: "Ann" } }, { author: { display_name: "Bob" } }],
      primary_location: { landing_page_url: "https://x", source: { display_name: "J" } },
      abstract_inverted_index: { Hi: [0] },
    },
    3,
  );
  assert.deepEqual(r, {
    db: "openalex",
    id: "W1",
    doi: "10.1234/abc",
    title: "A paper",
    year: 2021,
    authors: ["Ann", "Bob"],
    journal: "J",
    abstract: "Hi",
    url: "https://x",
    rank: 3,
  });
});

test("KCI XML을 읽는다: 국문 제목·초록 우선, 소속 제거, 빈 값 처리", () => {
  const { records, total } = parseKciXml(KCI_XML, 10);
  assert.equal(total, 25);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], {
    db: "kci",
    id: "ART001143784",
    doi: "10.1234/abc",
    title: "초등학교 컴퓨터 교과서에 나온 컴퓨터 용어 분석",
    year: 2004,
    authors: ["김갑수", "이순영"],
    journal: "컴퓨터교육학회논문지",
    abstract: "국문 초록 & 내용",
    url: "https://www.kci.go.kr/x?artiId=ART001143784",
    rank: 10,
  });
  assert.equal(records[1].title, "English only title");
  assert.equal(records[1].doi, null);
  assert.equal(records[1].abstract, null);
});

test("KCI 오류 응답은 예외가 된다", () => {
  assert.throws(() => parseKciXml("<MetaData><error>인증키 오류</error></MetaData>"), /인증키 오류/);
});

test("번갈아 섞고, DOI가 같으면 하나로 합친다", () => {
  const merged = mergeRecords([
    [rec({ db: "openalex", id: "W1", rank: 0, doi: "10.1/a" }), rec({ db: "openalex", id: "W2", rank: 1 })],
    [rec({ db: "kci", id: "K1", rank: 0 }), rec({ db: "kci", id: "K2", rank: 1, doi: "10.1/a", abstract: "초록" })],
  ]);
  assert.deepEqual(
    merged.map((r) => r.keys),
    [["doi:10.1/a", "openalex:W1", "kci:K2"], ["kci:K1"], ["openalex:W2"]],
  );
  assert.deepEqual(merged[0].dbs, ["openalex", "kci"]);
  assert.equal(merged[0].abstract, "초록");
});

test("DOI가 없으면 제목+출판연도로 합친다 (대소문자·문장부호 무시)", () => {
  const merged = mergeRecords([
    [rec({ db: "openalex", id: "W1", rank: 0, title: "Deep Learning: A Survey", year: 2019, doi: "10.9/x" })],
    [rec({ db: "kci", id: "K1", rank: 0, title: "deep learning - a survey", year: 2019 })],
    [rec({ db: "kci", id: "K2", rank: 1, title: "deep learning - a survey", year: 2020 })],
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0].keys, ["doi:10.9/x", "openalex:W1", "kci:K1"]);
});

test("더 보기: 기존 결과는 바꾸지 않고, 중복은 기존 결과에 합친다", () => {
  const first = mergeRecords([[rec({ db: "openalex", id: "W1", rank: 0, doi: "10.1/a" })]]);
  const next = mergeRecords([[rec({ db: "kci", id: "K9", rank: 10, doi: "10.1/a" }), rec({ db: "kci", id: "K10", rank: 11 })]], first);
  assert.equal(first[0].dbs.length, 1);
  assert.equal(next.length, 2);
  assert.deepEqual(next[0].dbs, ["openalex", "kci"]);
  assert.equal(next[1].order, 1);
});

test("출판연도순은 최신 먼저, 연도 없음은 맨 뒤", () => {
  const merged = mergeRecords([
    [rec({ db: "openalex", id: "A", rank: 0, year: 2001 }), rec({ db: "openalex", id: "B", rank: 1, year: null }), rec({ db: "openalex", id: "C", rank: 2, year: 2024 })],
  ]);
  assert.deepEqual(sortResults(merged, "year").map((r) => r.keys[0]), ["openalex:C", "openalex:A", "openalex:B"]);
  assert.deepEqual(sortResults(merged, "relevance").map((r) => r.keys[0]), ["openalex:A", "openalex:B", "openalex:C"]);
});

test("저자 표시: 첫 저자 외 n명", () => {
  assert.equal(formatAuthors(["가", "나", "다"]), "가 외 2명");
  assert.equal(formatAuthors(["가"]), "가");
  assert.equal(formatAuthors([]), "저자 정보 없음");
});

test("한 학술 DB가 실패해도 다른 쪽 결과는 돌려준다", async () => {
  const fetcher = (async (input: URL | RequestInfo) => {
    const url = String(input);
    if (url.includes("openalex")) {
      return new Response(JSON.stringify({ meta: { count: 50 }, results: [{ id: "https://openalex.org/W1", title: "T" }] }));
    }
    return new Response("down", { status: 503 });
  }) as typeof fetch;
  const page = await searchAcademicDbs("q", 1, { kciApiKey: "k", fetcher });
  assert.equal(page.lists.length, 1);
  assert.equal(page.lists[0][0].id, "W1");
  assert.equal(page.hasMore, true);
  assert.equal(page.failures.length, 1);
  assert.match(page.failures[0].message, /^KCI 결과를 가져오지 못했습니다 \(KCI 응답 오류 \(HTTP 503\)\)$/);
});

test("KCI 인증키가 없으면 KCI만 실패로 안내한다", async () => {
  const fetcher = (async () => new Response(JSON.stringify({ meta: { count: 1 }, results: [] }))) as typeof fetch;
  const page = await searchAcademicDbs("q", 1, { fetcher });
  assert.equal(page.failures[0].db, "kci");
  assert.match(page.failures[0].message, /KCI_API_KEY/);
  assert.equal(page.hasMore, false);
});
