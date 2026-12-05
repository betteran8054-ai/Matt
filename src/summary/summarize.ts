import type { SummaryStore } from "./store.ts";

export const SUMMARY_MODEL = "claude-haiku-5-5";
export const MAX_FINDINGS = 3;
const NO_BASIS_MARKER = "근거 없음";

export type KeyFindings =
  | { status: "ok"; bullets: string[]; cached: boolean }
  | { status: "no-basis" };

export type SummarizeInput = { keys: string[]; title: string; abstract: string | null };

export type SummarizeDeps = {
  apiKey?: string;
  store: SummaryStore;
  fetcher?: typeof fetch;
};

export const SYSTEM_PROMPT = `당신은 연구자를 돕는 조수입니다. 주어진 논문 초록만 근거로, 이 논문이 주로 발견한 것을 한국어로 정리합니다.

규칙:
- 발견(결과)을 최대 ${MAX_FINDINGS}개, 각각 "- "로 시작하는 한 문장으로 씁니다.
- 초록에 없는 내용은 절대 추측하거나 덧붙이지 않습니다.
- 연구 목적이나 방법만 있고 발견이 없으면, 다른 말 없이 "${NO_BASIS_MARKER}"이라고만 답합니다.
- 머리말, 맺음말, 제목 없이 글머리표만 출력합니다.`;

export function buildUserMessage(title: string, abstract: string): string {
  return `제목: ${title}\n\n초록:\n${abstract}`;
}

/** 모델 답에서 글머리표만 뽑는다. "근거 없음"이면 null. */
export function parseFindings(text: string): string[] | null {
  const trimmed = text.trim();
  if (trimmed === "" || trimmed.startsWith(NO_BASIS_MARKER)) return null;
  const bullets = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[-•*·]\s+/.test(l))
    .map((l) => l.replace(/^[-•*·]\s+/, "").trim())
    .filter((l) => l.length > 0)
    .slice(0, MAX_FINDINGS);
  return bullets.length > 0 ? bullets : null;
}

/** CONTEXT.md의 "핵심 발견 요약"을 만든다. 한 번 만든 요약은 논문 키로 보관해 다시 쓴다. */
export async function getKeyFindings(
  input: SummarizeInput,
  { apiKey, store, fetcher = fetch }: SummarizeDeps,
): Promise<KeyFindings> {
  const cached = store.get(input.keys);
  if (cached) return { status: "ok", bullets: cached, cached: true };

  const abstract = input.abstract?.trim();
  if (!abstract) return { status: "no-basis" };

  if (!apiKey) throw new Error("Anthropic API 키(ANTHROPIC_API_KEY)가 설정되지 않았습니다");

  const res = await fetcher("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: SUMMARY_MODEL,
      max_tokens: 600,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(input.title, abstract) }],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`요약 생성 실패 (HTTP ${res.status}) ${detail.slice(0, 200)}`);
  }
  const body = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");

  const bullets = parseFindings(text);
  if (!bullets) return { status: "no-basis" };
  store.put(input.keys, bullets);
  return { status: "ok", bullets, cached: false };
}
