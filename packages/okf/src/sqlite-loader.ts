/**
 * Shared dynamic loader for optional `better-sqlite3` peer/optional dependency.
 */

export interface BetterSqliteStatement {
  run(...params: unknown[]): { lastInsertRowid: number | bigint };
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
}

export interface BetterSqliteDatabase {
  exec(sql: string): unknown;
  prepare(sql: string): BetterSqliteStatement;
  pragma(src: string): unknown;
  close(): void;
}

export type BetterSqliteCtor = new (
  path: string,
  options?: { readonly readonly?: boolean },
) => BetterSqliteDatabase;

export async function loadBetterSqlite3(purpose: string): Promise<BetterSqliteCtor> {
  try {
    const mod = (await import("better-sqlite3")) as unknown as {
      default?: BetterSqliteCtor;
    } & BetterSqliteCtor;
    return (mod.default ?? mod) as BetterSqliteCtor;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(
      `${purpose} requires better-sqlite3 (npm install better-sqlite3): ${msg}`,
    );
  }
}
