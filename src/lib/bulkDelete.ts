export interface BulkDeleteResult {
  deleted: number;
  failures: string[];
}

/**
 * Deletes marked items one at a time through the same API as a single delete,
 * so every server-side check still applies and the admin rate limit is not hit.
 * `remove` returns null on success or an error message.
 */
export async function deleteEach<T>(
  items: T[],
  remove: (item: T) => Promise<string | null>,
  describe: (item: T) => string,
): Promise<BulkDeleteResult> {
  const result: BulkDeleteResult = { deleted: 0, failures: [] };
  for (const item of items) {
    let error: string | null;
    try {
      error = await remove(item);
    } catch (thrown) {
      error = thrown instanceof Error ? thrown.message : 'The server could not be reached.';
    }
    if (error) result.failures.push(`${describe(item)}: ${error}`);
    else result.deleted++;
  }
  return result;
}
