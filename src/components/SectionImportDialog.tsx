/**
 * Import sections from another save — deep-linkable via ?import=1.
 * Two steps: pick a valid source save, then import individual byte-range
 * sections with confirmation. Logic unchanged from the proven panel.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { type TransferableSection, transferableSections } from "../domain/rebirth/dashboardDefinitions";
import { validateRebirthSave } from "../domain/rebirth/RebirthSaveEditor";
import { localizeDomainError } from "../domainErrors";
import { localizeValidationMessage, useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { localizeRisk } from "../i18nUtils";
import { playSfx } from "../sfx";
import "./dialogs.css";
import { Badge, DialogShell, GameButton, Icons, SectionTitle } from "./ui";

interface SectionImportDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SectionImportDialog({ open, onClose }: SectionImportDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange } = useSave();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceBytes, setSourceBytes] = useState<ArrayBuffer | null>(null);
  const [sourceFilename, setSourceFilename] = useState<string>("");
  const [sourceError, setSourceError] = useState<string>("");
  const [confirmSection, setConfirmSection] = useState<TransferableSection | null>(null);

  async function handleSourceFile(file: File): Promise<void> {
    setSourceError("");
    setSourceBytes(null);
    try {
      const buf = await file.arrayBuffer();
      const validation = validateRebirthSave(file.name, buf);
      if (!validation.isValid) {
        setSourceError(localizeValidationMessage(validation, t));
        return;
      }
      playSfx("file_load");
      setSourceBytes(buf);
      setSourceFilename(file.name);
    } catch (error) {
      setSourceError(error instanceof Error && error.message ? localizeDomainError(error, t) : t("sectionImport.invalidSource"));
    }
  }

  function confirmImport(): void {
    if (!confirmSection || !sourceBytes) return;
    playSfx("confirm");
    try {
      const { changedBytes } = editor.importSection(sourceBytes, confirmSection);
      track("feature_used", { feature: "section_import" });
      toast.success(t("sectionImport.importedBytes", {
        changed: changedBytes,
        label: localizeTransferableSectionLabel(t, confirmSection),
      }));
    } catch (error) {
      toast.error(t("sectionImport.importFailed", {
        defaultValue: "Could not import {{label}}: {{message}}",
        label: localizeTransferableSectionLabel(t, confirmSection),
        message: localizeDomainError(error, t),
      }));
    } finally {
      // Bytes may have changed even if the import threw part-way through.
      notifyChange();
      setConfirmSection(null);
    }
  }

  return (
    <>
      <DialogShell
        open={open}
        width={680}
        title={t("sectionImport.title")}
        onClose={onClose}
        actions={<GameButton sfx={null} onClick={onClose}>{t("common.close")}</GameButton>}
      >
        <SectionTitle>{t("sectionImport.selectSource")}</SectionTitle>
        <div className="rb-import-source">
          <GameButton size="sm" variant="primary" icon={Icons.Upload} sfx={null} onClick={() => fileInputRef.current?.click()}>
            {t("sectionImport.browse")}
          </GameButton>
          <input
            ref={fileInputRef}
            hidden
            type="file"
            accept=".sav"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleSourceFile(file);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          />
          {sourceBytes && <Badge tone="success" icon={Icons.Check}>{sourceFilename}</Badge>}
        </div>
        {sourceError && (
          <div className="rb-callout-box rb-callout-box--danger" role="alert">
            <Icons.AlertTriangle size={16} aria-hidden />
            <span>{sourceError}</span>
          </div>
        )}

        <SectionTitle>{t("sectionImport.chooseSections")}</SectionTitle>
        <div className="rb-import-list">
          {transferableSections.map((section) => (
            <div key={section.id} className="rb-import-row">
              <div className="rb-import-row__main">
                <div className="rb-import-row__head">
                  <span className="rb-import-row__name">{localizeTransferableSectionLabel(t, section)}</span>
                  <Badge tone={section.risk === "safe" ? "success" : "warning"}>{localizeRisk(t, section.risk)}</Badge>
                </div>
                <span className="rb-import-row__desc">{localizeTransferableSectionDescription(t, section)}</span>
              </div>
              <GameButton
                size="sm"
                icon={Icons.Download}
                sfx="modal_open"
                disabled={!sourceBytes}
                description={localizeTransferableSectionDescription(t, section)}
                aria-label={t("sectionImport.importNamed", { label: localizeTransferableSectionLabel(t, section) })}
                onClick={() => setConfirmSection(section)}
              >
                {t("common.import")}
              </GameButton>
            </div>
          ))}
        </div>
      </DialogShell>

      <DialogShell
        open={!!confirmSection}
        title={t("sectionImport.confirmTitle")}
        onClose={() => setConfirmSection(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setConfirmSection(null)}>{t("common.cancel")}</GameButton>
            <GameButton variant="primary" icon={Icons.Download} sfx={null} onClick={confirmImport}>{t("common.import")}</GameButton>
          </>
        )}
      >
        {confirmSection && (
          <>
            <p className="rb-import-confirm__name">{localizeTransferableSectionLabel(t, confirmSection)}</p>
            <p className="rb-note">{localizeTransferableSectionDescription(t, confirmSection)}</p>
            <div className="rb-callout-box rb-callout-box--warning">
              <Icons.AlertTriangle size={16} aria-hidden />
              <span>{t("sectionImport.confirmBody", { filename: sourceFilename })}</span>
            </div>
          </>
        )}
      </DialogShell>
    </>
  );
}

type TFn = ReturnType<typeof useTranslation>["t"];

function localizeTransferableSectionLabel(t: TFn, section: TransferableSection): string {
  return t(`sectionImport.sections.${section.id}.label`, { defaultValue: section.label });
}

function localizeTransferableSectionDescription(t: TFn, section: TransferableSection): string {
  return t(`sectionImport.sections.${section.id}.description`, { defaultValue: section.description });
}
