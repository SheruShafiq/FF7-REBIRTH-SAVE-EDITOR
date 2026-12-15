/**
 * First-visit analytics question. Only exists on the web build with analytics
 * configured, and only until the user has chosen. Not a modal: the editor is
 * fully usable while it is showing, and nothing is collected until "Allow".
 * Both answers are the same kind of button, on the same layer.
 */
import { useTranslation } from "react-i18next";

import { isAnalyticsAvailable, setConsent } from "../../analytics";
import { useAnalyticsConsent } from "../../analytics/useConsent";
import { GameButton } from "../ui";
import "./privacy.css";
import { openPrivacyDialog } from "./privacyDialogStore";

export function ConsentBanner() {
  const { t } = useTranslation();
  const consent = useAnalyticsConsent();

  if (consent !== "unset" || !isAnalyticsAvailable()) return null;

  return (
    <aside className="rb-consent" role="region" aria-label={t("privacy.banner.label")}>
      <p className="rb-consent__text">
        {t("privacy.banner.text")}{" "}
        <button type="button" className="rb-consent__link" data-nav="" onClick={openPrivacyDialog}>
          {t("privacy.banner.more")}
        </button>
      </p>
      <div className="rb-consent__actions">
        <GameButton size="sm" onClick={() => setConsent("denied")}>{t("privacy.decline")}</GameButton>
        <GameButton size="sm" onClick={() => setConsent("granted")}>{t("privacy.allow")}</GameButton>
      </div>
    </aside>
  );
}
