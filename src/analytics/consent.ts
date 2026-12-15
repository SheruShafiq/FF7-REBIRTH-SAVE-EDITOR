/**
 * The user's analytics choice, remembered in localStorage (never a cookie,
 * never sent anywhere). Every storage access is guarded: blocked site data,
 * private modes and sandboxed frames must not break the app, they only mean
 * the choice lasts for this page load.
 */

export const CONSENT_STORAGE_KEY = "rebirth-save-editor:analytics-consent";

/** Bump when what is collected changes materially, so everyone is asked again. */
export const CONSENT_VERSION = 1;

/** A choice is asked again after 13 months, the lifetime of the analytics cookie. */
export const CONSENT_MAX_AGE_MS = 395 * 24 * 60 * 60 * 1000;

export type ConsentChoice = "granted" | "denied";
/** "unset" = the user has not chosen yet (treated exactly like "denied" for sending). */
export type ConsentState = ConsentChoice | "unset";

export interface StoredConsent {
  /** CONSENT_VERSION at the time of the choice. */
  v: number;
  choice: ConsentChoice;
  /** When the choice was made (ms since epoch). */
  ts: number;
}

export interface ConsentStore {
  get(): ConsentState;
  set(choice: ConsentChoice): void;
  /** Re-reads storage (another tab may have changed the choice). */
  refresh(): void;
  subscribe(listener: (state: ConsentState) => void): () => void;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | undefined {
  return typeof window === "undefined" ? undefined : window.localStorage;
}

export function parseStoredConsent(raw: unknown, now: number): ConsentState {
  if (typeof raw !== "string" || !raw) return "unset";

  try {
    const record = JSON.parse(raw) as Partial<StoredConsent> | null;
    if (!record || typeof record !== "object") return "unset";
    if (record.v !== CONSENT_VERSION) return "unset";
    if (record.choice !== "granted" && record.choice !== "denied") return "unset";
    if (typeof record.ts !== "number" || !Number.isFinite(record.ts)) return "unset";
    // A timestamp from the future is not trustworthy either.
    if (record.ts > now + 24 * 60 * 60 * 1000 || now - record.ts > CONSENT_MAX_AGE_MS) return "unset";
    return record.choice;
  } catch {
    return "unset";
  }
}

export function createConsentStore(
  getStorage: () => StorageLike | undefined = defaultStorage,
  now: () => number = Date.now,
): ConsentStore {
  const listeners = new Set<(state: ConsentState) => void>();
  let state: ConsentState | undefined;

  function read(): ConsentState {
    try {
      return parseStoredConsent(getStorage()?.getItem(CONSENT_STORAGE_KEY), now());
    } catch {
      return "unset";
    }
  }

  function notify(next: ConsentState): void {
    for (const listener of [...listeners]) {
      try {
        listener(next);
      } catch {
        // A broken listener must not stop the others (or the caller).
      }
    }
  }

  return {
    get() {
      state ??= read();
      return state;
    },
    set(choice) {
      if (choice !== "granted" && choice !== "denied") return;
      state = choice;
      try {
        const record: StoredConsent = { v: CONSENT_VERSION, choice, ts: now() };
        getStorage()?.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
      } catch {
        // Storage unavailable: the choice still applies until the page is closed.
      }
      notify(choice);
    },
    refresh() {
      const next = read();
      if (next === state) return;
      state = next;
      notify(next);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
