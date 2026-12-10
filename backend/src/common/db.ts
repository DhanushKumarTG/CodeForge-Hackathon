/**
 * TypeORM returns `[rows, affectedCount]` for UPDATE and DELETE ... RETURNING on Postgres, but plain
 * `rows` for SELECT and INSERT. This always gives back the rows.
 */
export function returned<T = Record<string, any>>(result: unknown): T[] {
  const r = result as unknown[];
  return (Array.isArray(r) && Array.isArray(r[0]) ? r[0] : r) as T[];
}
