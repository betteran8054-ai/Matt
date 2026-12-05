/** 핵심 발견 요약 보관소. 논문 키(doi:…, openalex:…, kci:…) 중 하나로 찾는다. */
export type SummaryStore = {
  get(keys: string[]): string[] | null;
  put(keys: string[], bullets: string[]): void;
};

export function memoryStore(): SummaryStore {
  const map = new Map<string, string[]>();
  return {
    get: (keys) => keys.map((k) => map.get(k)).find((v) => v !== undefined) ?? null,
    put: (keys, bullets) => keys.forEach((k) => map.set(k, bullets)),
  };
}

type Statement = {
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): unknown;
};
type Database = { exec(sql: string): void; prepare(sql: string): Statement };
type SqliteModule = { DatabaseSync: new (path: string) => Database };

/**
 * Node 내장 SQLite(node:sqlite, Node 22.13 이상)를 쓴다. 별도 패키지가 필요 없다.
 * 번들러가 건드리지 않도록 process.getBuiltinModule로 불러온다.
 */
export function sqliteStore(path: string): SummaryStore {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as SqliteModule;
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS key_findings (
    paper_key TEXT PRIMARY KEY,
    bullets TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const select = db.prepare("SELECT bullets FROM key_findings WHERE paper_key = ?");
  const upsert = db.prepare(
    "INSERT INTO key_findings (paper_key, bullets) VALUES (?, ?) ON CONFLICT(paper_key) DO UPDATE SET bullets = excluded.bullets",
  );
  return {
    get(keys) {
      for (const k of keys) {
        const row = select.get(k) as { bullets: string } | undefined;
        if (row) return JSON.parse(row.bullets) as string[];
      }
      return null;
    },
    put(keys, bullets) {
      const json = JSON.stringify(bullets);
      db.exec("BEGIN");
      try {
        for (const k of keys) upsert.run(k, json);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
