/** Questions and explanations about the open save. Mounted once above the routes. */
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import type { InventorySafetyIssue } from "../core/model";
import { formatInventorySafetyIssue, useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";
import { SaveFolder } from "./SaveFolder";
import { closePutBackHelp, usePutBackHelpOpen } from "./putBackStore";
import { DialogShell, GameButton, Icons } from "./ui";

/** Where each problem can be fixed. */
function pageFor(issue: InventorySafetyIssue): { path: string; labelKey: string } {
  if (issue.type === "equipment" && /materia|ownerMark/i.test(issue.messageKey?.split(".").at(-1) ?? "")) {
    return { path: "/materia/loadouts", labelKey: "sections.materiaLoadouts" };
  }
  return issue.type === "dangling-equipment" || issue.type === "equipment"
    ? { path: "/characters", labelKey: "sections.characters" }
    : { path: "/inventory", labelKey: "sections.inventory" };
}

export function SaveQuestions() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { blockingIssues, clearBlockingIssues, pendingDiscard, resolveDiscard, saveFile } = useSave();
  const putBackOpen = usePutBackHelpOpen();

  return (
    <>
      <DialogShell
        open={pendingDiscard}
        title={t("app.discardDialog.title")}
        onClose={() => resolveDiscard(false)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => resolveDiscard(false)}>{t("app.discardDialog.keep")}</GameButton>
            <GameButton variant="danger" sfx={null} onClick={() => resolveDiscard(true)}>{t("app.discardDialog.discard")}</GameButton>
          </>
        )}
      >
        <p className="rb-note">{t("app.discardDialog.body", { filename: saveFile?.filename ?? "" })}</p>
      </DialogShell>

      <DialogShell
        open={blockingIssues.length > 0}
        width={620}
        title={t("app.blockedDialog.title")}
        description={t("app.blockedDialog.body")}
        sfx={false}
        onClose={clearBlockingIssues}
        actions={<GameButton sfx="cancel" onClick={clearBlockingIssues}>{t("common.close")}</GameButton>}
      >
        <ul className="rb-issue-list rb-issue-list--danger">
          {blockingIssues.map((issue, index) => {
            const page = pageFor(issue);
            return (
              <li key={`${issue.type}-${issue.slot ?? "global"}-${index}`}>
                <Icons.AlertTriangle size={15} aria-hidden />
                <span>{formatInventorySafetyIssue(issue, t)}</span>
                <GameButton size="sm" sfx={null} onClick={() => { playSfx("nav"); clearBlockingIssues(); navigate(page.path); }}>
                  {t("app.blockedDialog.open", { page: t(page.labelKey) })}
                </GameButton>
              </li>
            );
          })}
        </ul>
      </DialogShell>

      <DialogShell
        open={putBackOpen}
        width={620}
        title={t("putBack.title")}
        description={t("putBack.intro", { filename: saveFile?.filename ?? "ff7rebirth001.sav" })}
        onClose={() => closePutBackHelp(false)}
        actions={(
          <>
            <GameButton variant="ghost" sfx="cancel" onClick={() => closePutBackHelp(true)}>{t("putBack.never")}</GameButton>
            <GameButton variant="primary" onClick={() => closePutBackHelp(false)}>{t("putBack.done")}</GameButton>
          </>
        )}
      >
        <ol className="rb-steps">
          <li>{t("putBack.closeGame")}</li>
          <li>{t("putBack.openFolder")}<SaveFolder /></li>
          <li>{t("putBack.keepOld")}</li>
          <li>{t("putBack.move", { filename: saveFile?.filename ?? "ff7rebirth001.sav" })}</li>
          <li>{t("putBack.cloud")}</li>
        </ol>
      </DialogShell>
    </>
  );
}
