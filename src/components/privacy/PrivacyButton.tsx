import { useTranslation } from "react-i18next";

import { GameButton, IconButton, Icons } from "../ui";
import { openPrivacyDialog } from "./privacyDialogStore";

/** Entry point to the privacy text and the analytics choice. `compact` is the icon-only top-bar form. */
export function PrivacyButton({ compact }: { compact?: boolean }) {
  const { t } = useTranslation();
  const label = t("privacy.entry");

  if (compact) {
    return <IconButton icon={Icons.ShieldCheck} label={label} description={t("privacy.entryDesc")} sfx={null} onClick={openPrivacyDialog} />;
  }

  return (
    <GameButton variant="ghost" size="sm" icon={Icons.ShieldCheck} sfx={null} onClick={openPrivacyDialog}>
      {label}
    </GameButton>
  );
}
