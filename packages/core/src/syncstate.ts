/** One readable line for a sync error; the raw message stays available on tap. */
export function syncErrorSummary(error: string): string {
  if (/timed? ?out|offline/i.test(error)) return 'Offline · retrying automatically';
  return 'Sync failed · retrying automatically';
}
