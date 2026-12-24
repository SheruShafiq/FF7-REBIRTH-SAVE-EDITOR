import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import "../../i18n";
import { getConsent, initAnalytics, setConsent } from "../../analytics";
import { CONSENT_STORAGE_KEY } from "../../analytics/consent";
import { isAllowedExternalUrl } from "../../desktop/desktopSecurity";
import en from "../../locales/en.json";
import es from "../../locales/es.json";
import ja from "../../locales/ja.json";
import { createMemoryStorage } from "../../test/memoryStorage";
import { ConsentBanner } from "./ConsentBanner";
import { PrivacyButton } from "./PrivacyButton";
import { PrivacyDialog } from "./PrivacyDialog";
import { closePrivacyDialog } from "./privacyDialogStore";
import { MAINTAINER_URL, PRIVACY_CONTACT_URL } from "./privacyLinks";
import { PRIVACY_SECTIONS } from "./privacySections";

// The real module, except that "could analytics run here?" and "is this the
// desktop app?" are switchable; under vitest both are otherwise always false.
const runtime = vi.hoisted(() => ({ available: false, desktop: false }));

vi.mock("../../analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../analytics")>()),
  isAnalyticsAvailable: () => runtime.available,
  isDesktopApp: () => runtime.desktop,
}));

function Screen() {
  return (
    <>
      <PrivacyButton />
      <ConsentBanner />
      <PrivacyDialog />
    </>
  );
}

/** The store is a module singleton, so "no choice yet" is restored by clearing storage and re-reading it. */
function resetConsent(): void {
  window.localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: CONSENT_STORAGE_KEY }));
}

// Installs the cross-tab "storage" listener that resetConsent() relies on.
beforeAll(() => initAnalytics());

beforeEach(() => {
  vi.stubGlobal("localStorage", createMemoryStorage());
  runtime.available = false;
  runtime.desktop = false;
});

afterEach(() => {
  cleanup();
  closePrivacyDialog();
  vi.unstubAllGlobals();
});

describe("consent banner", () => {
  it("does not exist when analytics cannot run here (desktop, dev, no measurement id)", () => {
    render(<Screen />);

    expect(screen.queryByRole("region", { name: /analytics consent/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
  });

  it("offers Decline and Allow as equal buttons, with nothing chosen in advance", () => {
    runtime.available = true;
    resetConsent();
    render(<Screen />);

    const banner = screen.getByRole("region", { name: /analytics consent/i });
    const decline = within(banner).getByRole("button", { name: "Decline" });
    const allow = within(banner).getByRole("button", { name: "Allow" });

    expect(getConsent()).toBe("unset");
    expect(banner).toHaveTextContent(/never leave this device/i);
    // Same component, same variant, same size: neither answer is styled as the "main" one.
    expect(allow.className).toBe(decline.className);
    expect(allow.className).not.toMatch(/primary/);
    expect(decline.parentElement).toBe(allow.parentElement);
    expect(within(banner).queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("disappears after Decline and remembers the choice", async () => {
    runtime.available = true;
    resetConsent();
    const user = userEvent.setup();
    render(<Screen />);

    await user.click(screen.getByRole("button", { name: "Decline" }));

    expect(getConsent()).toBe("denied");
    expect(screen.queryByRole("region", { name: /analytics consent/i })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY)!)).toMatchObject({ choice: "denied", v: 1 });
  });

  it("disappears after Allow and remembers the choice", async () => {
    runtime.available = true;
    resetConsent();
    const user = userEvent.setup();
    render(<Screen />);

    await user.click(screen.getByRole("button", { name: "Allow" }));

    expect(getConsent()).toBe("granted");
    expect(screen.queryByRole("region", { name: /analytics consent/i })).not.toBeInTheDocument();
  });

  it("links to the privacy text", async () => {
    runtime.available = true;
    resetConsent();
    const user = userEvent.setup();
    render(<Screen />);

    const banner = screen.getByRole("region", { name: /analytics consent/i });
    await user.click(within(banner).getByRole("button", { name: /privacy & analytics/i }));

    expect(screen.getByRole("dialog", { name: /privacy & analytics/i })).toBeInTheDocument();
  });
});

describe("privacy dialog", () => {
  it("opens from the entry button and shows every section of the privacy text", async () => {
    const user = userEvent.setup();
    render(<Screen />);

    await user.click(screen.getByRole("button", { name: /privacy & analytics/i }));

    const dialog = screen.getByRole("dialog", { name: /privacy & analytics/i });
    for (const id of PRIVACY_SECTIONS) {
      expect(within(dialog).getByText(en.privacy.sections[id].title)).toBeInTheDocument();
    }
    expect(dialog).toHaveTextContent(/Google Ireland Limited/);
    expect(dialog).toHaveTextContent(/_ga and _ga_/);
    expect(dialog).toHaveTextContent(/13 months/);
    expect(dialog).not.toHaveTextContent("{{");
  });

  it("offers no analytics switch where analytics cannot run, and says so", async () => {
    const user = userEvent.setup();
    render(<Screen />);
    await user.click(screen.getByRole("button", { name: /privacy & analytics/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("status")).toHaveTextContent(en.privacy.status.unavailable);
    expect(within(dialog).queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Decline" })).not.toBeInTheDocument();
  });

  it("tells desktop users that the app has no analytics, with no switch", async () => {
    runtime.desktop = true;
    // Even if something claimed analytics were available, the desktop app shows no switch.
    runtime.available = true;
    setConsent("granted");
    const user = userEvent.setup();
    render(<><PrivacyButton /><PrivacyDialog /></>);
    await user.click(screen.getByRole("button", { name: /privacy & analytics/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("status")).toHaveTextContent(en.privacy.status.desktop);
    expect(within(dialog).queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
  });

  it("lets the user change the choice at any time, withdrawing as easily as allowing", async () => {
    runtime.available = true;
    resetConsent();
    setConsent("granted");
    const user = userEvent.setup();
    render(<Screen />);
    await user.click(screen.getByRole("button", { name: /privacy & analytics/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("status")).toHaveTextContent(en.privacy.status.granted);
    expect(within(dialog).getByRole("button", { name: "Allow" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(dialog).getByRole("button", { name: "Decline" }));
    expect(getConsent()).toBe("denied");
    expect(within(dialog).getByRole("status")).toHaveTextContent(en.privacy.status.denied);
    expect(within(dialog).getByRole("button", { name: "Decline" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(dialog).getByRole("button", { name: "Allow" }));
    expect(getConsent()).toBe("granted");
  });

  it("only links to hosts the desktop shell already allows", async () => {
    expect(isAllowedExternalUrl(MAINTAINER_URL)).toBe(true);
    expect(isAllowedExternalUrl(PRIVACY_CONTACT_URL)).toBe(true);

    const user = userEvent.setup();
    render(<Screen />);
    await user.click(screen.getByRole("button", { name: /privacy & analytics/i }));

    const links = within(screen.getByRole("dialog")).getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(isAllowedExternalUrl(link.getAttribute("href"))).toBe(true);
      expect(link).toHaveAttribute("rel", "noreferrer");
    }
  });
});

describe("privacy text", () => {
  it.each([
    ["en", en.privacy],
    ["ja", ja.privacy],
    ["es", es.privacy],
  ] as const)("%s has a title and body for every section", (_language, privacy) => {
    for (const id of PRIVACY_SECTIONS) {
      expect(privacy.sections[id].title.trim()).not.toBe("");
      expect(privacy.sections[id].body.trim()).not.toBe("");
    }
    expect(Object.keys(privacy.sections).sort()).toEqual([...PRIVACY_SECTIONS].sort());
  });

  it("is actually translated, not an English copy", () => {
    for (const id of PRIVACY_SECTIONS) {
      expect(ja.privacy.sections[id].body).not.toBe(en.privacy.sections[id].body);
      expect(ja.privacy.sections[id].body).toMatch(/[\u3040-\u30ff\u4e00-\u9faf]/);
    }
    expect(ja.privacy.banner.text).toMatch(/[\u3040-\u30ff\u4e00-\u9faf]/);
    for (const id of PRIVACY_SECTIONS) {
      expect(es.privacy.sections[id].body).not.toBe(en.privacy.sections[id].body);
    }
    expect(es.privacy.banner.text).not.toBe(en.privacy.banner.text);
  });

  it("names no analytics host, so the desktop bundle stays free of them", () => {
    const text = JSON.stringify([en.privacy, ja.privacy, es.privacy]);
    expect(text).not.toMatch(/googletagmanager\.com|google-analytics\.com|analytics\.google\.com/i);
  });
});
