import { useSyncExternalStore } from "react";

import { getConsent, subscribeConsent, type ConsentState } from "./index";

/** The user's analytics choice, re-rendering when it changes (here or in another tab). */
export function useAnalyticsConsent(): ConsentState {
  return useSyncExternalStore(subscribeConsent, getConsent);
}
