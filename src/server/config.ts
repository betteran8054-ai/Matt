import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { sqliteStore } from "../summary/store.ts";
import type { SummaryStore } from "../summary/store.ts";

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

export function searchConfig() {
  return { openAlexApiKey: env("OPENALEX_API_KEY"), kciApiKey: env("KCI_API_KEY") };
}

export function anthropicApiKey(): string | undefined {
  return env("ANTHROPIC_API_KEY");
}

const globalForStore = globalThis as unknown as { keyFindingsStore?: SummaryStore };

/** 핵심 발견 요약은 프로젝트의 data/key-findings.db 에 보관한다. */
export function keyFindingsStore(): SummaryStore {
  if (!globalForStore.keyFindingsStore) {
    const dir = join(process.cwd(), "data");
    mkdirSync(dir, { recursive: true });
    globalForStore.keyFindingsStore = sqliteStore(join(dir, "key-findings.db"));
  }
  return globalForStore.keyFindingsStore;
}
