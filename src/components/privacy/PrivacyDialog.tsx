/**
 * "Privacy & analytics": the privacy text plus, on the web build with
 * analytics configured, the allow / decline controls. Reachable at any time
 * from the load screen and the top bar, so withdrawing is as easy as agreeing.
 */
import { useTranslation } from "react-i18next";

import { gaPropertyCookieName, isAnalyticsAvailable, isDesktopApp, setConsent, type ConsentState } from "../../analytics";
import { useAnalyticsConsent } from "../../analytics/useConsent";
import { DialogShell, GameButton, Icons, SectionTitle } from "../ui";
import "./privacy.css";
import { closePrivacyDialog, usePrivacyDialogOpen } from "./privacyDialogStore";
import { MAINTAINER_URL, PRIVACY_CONTACT_URL } from "./privacyLinks";
import { PRIVACY_SECTIONS } from "./privacySections";

function statusKey(desktop: boolean, available: boolean, consent: ConsentState): string {
  if (desktop) return "privacy.status.desktop";
  if (!available) return "privacy.status.unavailable";
  if (consent === "granted") return "privacy.status.granted";
  if (consent === "denied") return "privacy.status.denied";
  return "privacy.status.unset";
}

export function PrivacyDialog() {
  const { t } = useTranslation();
  const open = usePrivacyDialogOpen();
  const consent = useAnalyticsConsent();

  if (!open) return null;

  const desktop = isDesktopApp();
  const available = !desktop && isAnalyticsAvailable();
  const granted = available && consent === "granted";

  return (
    <DialogShell
      open
      width={680}
      title={t("privacy.title")}
      description={t("privacy.summary")}
      onClose={closePrivacyDialog}
      actions={<GameButton sfx={null} onClick={closePrivacyDialog}>{t("common.close")}</GameButton>}
    >
      <div className={`rb-callout-box rb-callout-box--${granted ? "success" : "info"} rb-privacy__status`}>
        <Icons.ShieldCheck size={16} aria-hidden />
        <div className="rb-privacy__status-body">
          <span role="status">{t(statusKey(desktop, available, consent))}</span>
          {available && (
            <div className="rb-privacy__choice" role="group" aria-label={t("privacy.choiceLabel")}>
              <GameButton size="sm" aria-pressed={consent === "denied"} onClick={() => setConsent("denied")}>
                {t("privacy.decline")}
              </GameButton>
              <GameButton size="sm" aria-pressed={consent === "granted"} onClick={() => setConsent("granted")}>
                {t("privacy.allow")}
              </GameButton>
            </div>
          )}
        </div>
      </div>

      {PRIVACY_SECTIONS.map((id) => (
        <section key={id} className="rb-privacy__section">
          <SectionTitle>{t(`privacy.sections.${id}.title`)}</SectionTitle>
          <p className="rb-note">{t(`privacy.sections.${id}.body`, { cookie: gaPropertyCookieName() })}</p>
          {id === "who" && (
            <p className="rb-privacy__links">
              <a className="rb-privacy__link" data-nav="" href={MAINTAINER_URL} target="_blank" rel="noreferrer">
                {t("privacy.links.maintainer")} <Icons.ExternalLink size={12} aria-hidden />
              </a>
              <a className="rb-privacy__link" data-nav="" href={PRIVACY_CONTACT_URL} target="_blank" rel="noreferrer">
                {t("privacy.links.contact")} <Icons.ExternalLink size={12} aria-hidden />
              </a>
            </p>
          )}
        </section>
      ))}
    </DialogShell>
  );
}
