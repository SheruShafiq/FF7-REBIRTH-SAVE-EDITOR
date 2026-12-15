import { ConsentBanner } from "./ConsentBanner";
import { PrivacyDialog } from "./PrivacyDialog";

/** Mounted once, above the routes: the consent banner and the privacy dialog for every screen. */
export function PrivacyHost() {
  return (
    <>
      <ConsentBanner />
      <PrivacyDialog />
    </>
  );
}
