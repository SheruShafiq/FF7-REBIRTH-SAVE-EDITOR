/**
 * In-memory `Storage` for tests. Newer Node versions ship their own
 * `localStorage` global, which can leave `window.localStorage` undefined under
 * vitest's jsdom environment, so tests that need storage install this instead
 * of relying on whatever the runtime provides:
 *
 *   beforeEach(() => vi.stubGlobal("localStorage", createMemoryStorage()));
 *   afterEach(() => vi.unstubAllGlobals());
 */
export function createMemoryStorage(): Storage {
  const items = new Map<string, string>();

  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => (items.has(key) ? items.get(key)! : null),
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}
