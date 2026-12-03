/** Counted, ordered pagination for reporting. Never publish partial totals. */
type QueryResult<T> = { data: T | null; error: unknown };
export function requireQuery<T>(result: QueryResult<T>): T {
  if (result.error || result.data === null) throw new Error("Unable to retrieve complete business records.");
  return result.data;
}
type CountedPage<T> = QueryResult<T[]> & { count: number | null };
export async function readCompleteRows<T extends { id: string }>(
  fetchPage: (from: number, to: number) => PromiseLike<CountedPage<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  const ids = new Set<string>();
  let expected: number | null = null;
  const pageSize = 200;
  const maxRows = 20000;
  do {
    const page = await fetchPage(rows.length, rows.length + pageSize - 1);
    const data = requireQuery(page);
    if (page.count === null || !Number.isSafeInteger(page.count) || page.count < 0 ||
        page.count > maxRows || (expected !== null && page.count !== expected)) {
      throw new Error("Report size or record count changed; no partial totals returned.");
    }
    expected = page.count;
    for (const item of data) {
      if (ids.has(item.id)) throw new Error("Records changed while reading; retry the report.");
      ids.add(item.id);
      rows.push(item);
    }
    if (rows.length > expected || (!data.length && rows.length < expected)) {
      throw new Error("Incomplete report; no partial totals returned.");
    }
  } while (rows.length < expected);
  return rows;
}
