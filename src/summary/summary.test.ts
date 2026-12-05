import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getKeyFindings, parseFindings, SUMMARY_MODEL } from "./summarize.ts";
import { memoryStore, sqliteStore } from "./store.ts";

function claudeReplying(text: string, calls: unknown[] = []) {
  return (async (_url: unknown, init?: RequestInit) => {
    calls.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ content: [{ type: "text", text }] }));
  }) as typeof fetch;
}

test("글머리표를 최대 3개까지 뽑는다", () => {
  assert.deepEqual(parseFindings("- 가\n- 나\n• 다\n- 라"), ["가", "나", "다"]);
  assert.deepEqual(parseFindings("요약입니다:\n- 가"), ["가"]);
  assert.equal(parseFindings("근거 없음"), null);
  assert.equal(parseFindings("글머리표 없는 문장"), null);
});

test("초록이 없으면 AI를 부르지 않고 근거 없음", async () => {
  const calls: unknown[] = [];
  const r = await getKeyFindings(
    { keys: ["openalex:W1"], title: "T", abstract: "  " },
    { apiKey: "k", store: memoryStore(), fetcher: claudeReplying("- x", calls) },
  );
  assert.deepEqual(r, { status: "no-basis" });
  assert.equal(calls.length, 0);
});

test("요약을 만들고 보관한 뒤, 다른 키로도 다시 쓴다", async () => {
  const store = memoryStore();
  const calls: { model: string }[] = [];
  const first = await getKeyFindings(
    { keys: ["doi:10.1/a", "kci:K1"], title: "T", abstract: "초록" },
    { apiKey: "k", store, fetcher: claudeReplying("- 발견 하나\n- 발견 둘", calls) },
  );
  assert.deepEqual(first, { status: "ok", bullets: ["발견 하나", "발견 둘"], cached: false });
  assert.equal(calls[0].model, SUMMARY_MODEL);

  const again = await getKeyFindings(
    { keys: ["kci:K1"], title: "T", abstract: "초록" },
    { apiKey: "k", store, fetcher: claudeReplying("- 다른 답", calls) },
  );
  assert.deepEqual(again, { status: "ok", bullets: ["발견 하나", "발견 둘"], cached: true });
  assert.equal(calls.length, 1);
});

test("모델이 근거 없음이라고 하면 보관하지 않는다", async () => {
  const store = memoryStore();
  const r = await getKeyFindings(
    { keys: ["kci:K2"], title: "T", abstract: "목적만 있는 초록" },
    { apiKey: "k", store, fetcher: claudeReplying("근거 없음") },
  );
  assert.deepEqual(r, { status: "no-basis" });
  assert.equal(store.get(["kci:K2"]), null);
});

test("API 키가 없으면 알려 준다", async () => {
  await assert.rejects(
    getKeyFindings({ keys: ["x"], title: "T", abstract: "초록" }, { store: memoryStore() }),
    /ANTHROPIC_API_KEY/,
  );
});

test("SQLite 보관소는 다시 열어도 요약을 기억한다", () => {
  const dir = mkdtempSync(join(tmpdir(), "kf-"));
  try {
    const path = join(dir, "test.db");
    sqliteStore(path).put(["doi:10.1/a", "openalex:W1"], ["가", "나"]);
    const reopened = sqliteStore(path);
    assert.deepEqual(reopened.get(["openalex:W1"]), ["가", "나"]);
    assert.equal(reopened.get(["kci:none"]), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
