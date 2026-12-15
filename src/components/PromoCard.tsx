import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { assetPath } from "../core/assets";
import { useDescriptionHandlers } from "../input/description";
import { Badge, Icons } from "./ui";

const githubUrl = "https://github.com/SheruShafiq";
const xUrl = "https://x.com/home";

export function PromoCard() {
  const { t } = useTranslation();
  const paypalQrUrl = assetPath("qrcode.png");
  const descHandlers = useDescriptionHandlers(t("developerPromo.paypalAria", "Support development via PayPal"));

  return (
    <div className="rb-promo">
      <div className="rb-promo__body">
        <span className="rb-cluster"><Badge tone="gold">{t("developerPromo.builtBy")}</Badge></span>
        <span className="rb-promo__title">{t("developerPromo.message")}</span>
        <span className="rb-promo__pitch">{t("developerPromo.pitch")}</span>
        <div className="rb-promo__links">
          <a className="rb-btn rb-btn--sm" data-nav="" href={githubUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "github" })}>
            GitHub <Icons.ExternalLink size={13} aria-hidden />
          </a>
          <a className="rb-btn rb-btn--sm" data-nav="" href={xUrl} target="_blank" rel="noreferrer" onClick={() => track("promo_click", { id: "x" })}>
            X / Twitter <Icons.ExternalLink size={13} aria-hidden />
          </a>
        </div>
      </div>
      <a
        className="rb-promo__qr"
        data-nav=""
        href={paypalQrUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={t("developerPromo.paypalAria")}
        onClick={() => track("promo_click", { id: "paypal" })}
        {...descHandlers}
      >
        <img src={paypalQrUrl} alt={t("developerPromo.paypalAlt")} />
        <span>{t("developerPromo.paypalLabel")}</span>
      </a>
    </div>
  );
}
