let last = 0;

/**
 * A new id, always higher than the one before, so two can't match. It starts
 * from the time so it stays unique after a restart.
 */
export function generateId(): number {
  const now = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  last = Math.max(last + 1, now);
  return last;
}
