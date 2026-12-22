import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { assetPath } from "../core/assets";
import { Badge, Icons } from "./ui";

const githubUrl = "https://github.com/SheruShafiq";

/** `compact` leaves out the QR code, for the start screen. */
export function PromoCard({ compact }: { compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <div className={`rb-promo${compact ? " rb-promo--compact" : ""}`}>
      <div className="rb-promo__body">
        <span className="rb-cluster"><Badge tone="gold">{t("developerPromo.builtBy")}</Badge></span>
        <span className="rb-promo__title">{t("developerPromo.message")}</span>
        <span className="rb-promo__pitch">{t("developerPromo.pitch")}</span>
        <div className="rb-promo__links">
          <a className="rb-btn rb-btn--sm" data-nav="" href={githubUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "github" })}>
            GitHub <Icons.ExternalLink size={13} aria-hidden />
          </a>
        </div>
      </div>
      {!compact && (
        <div className="rb-promo__qr">
          <img src={assetPath("qrcode.png")} alt={t("developerPromo.paypalAlt")} />
          <span>{t("developerPromo.paypalLabel")}</span>
        </div>
      )}
    </div>
  );
}
