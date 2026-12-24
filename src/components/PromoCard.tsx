import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { assetPath } from "../core/assets";
import { Badge, Icons } from "./ui";

// The address in public/qrcode.png.
const paypalUrl = "https://www.paypal.com/qrcodes/managed/59ac60e2-55d5-4a55-9b49-c1b6769030c9?utm_source=consweb_more";
const githubUrl = "https://github.com/SheruShafiq";
const xUrl = "https://x.com/SheruJGR";
const linkedinUrl = "https://www.linkedin.com/in/sherushfq/";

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
          <a className="rb-btn rb-btn--sm" data-nav="" href={xUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "x" })}>
            X <Icons.ExternalLink size={13} aria-hidden />
          </a>
          <a className="rb-btn rb-btn--sm" data-nav="" href={linkedinUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "linkedin" })}>
            LinkedIn <Icons.ExternalLink size={13} aria-hidden />
          </a>
          <a className="rb-btn rb-btn--sm" data-nav="" href={paypalUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "paypal" })}>
            PayPal <Icons.ExternalLink size={13} aria-hidden />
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
