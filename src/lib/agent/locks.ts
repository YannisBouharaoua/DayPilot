/**
 * Serializes work per key (a conversation / Codex thread): two turns on the
 * same conversation run one after the other; different keys run in parallel.
 * Current implementation assumes a single IRO backend instance (in-memory).
 */
const chains = new Map<string, Promise<unknown>>();

export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = chains.get(key) ?? Promise.resolve();
  const run = previous.then(fn);
  // The chain only tracks completion; the caller alone observes the outcome of `run`.
  const settled: Promise<void> = run.then(() => undefined, () => undefined).finally(() => { if (chains.get(key) === settled) chains.delete(key); });
  chains.set(key, settled);
  return run;
}

/** For tests and diagnostics. */
export const pendingLocks = () => chains.size;
