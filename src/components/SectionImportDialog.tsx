/**
 * Import sections from another save — deep-linkable via ?import=1.
 * Two steps: pick a valid source save, then import individual byte-range
 * sections with confirmation. Logic unchanged from the proven panel.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { type TransferableSection, transferableSections } from "../domain/rebirth/dashboardDefinitions";
import { validateRebirthSave } from "../domain/rebirth/RebirthSaveEditor";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { localizeRisk } from "../i18nUtils";
import { playSfx } from "../sfx";
import { Chip, DialogShell, GameButton, SubHeader } from "./ui";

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
        setSourceError(localizeSourceValidationMessage(t, validation.message));
        return;
      }
      playSfx("file_load");
      setSourceBytes(buf);
      setSourceFilename(file.name);
    } catch (error) {
      setSourceError(error instanceof Error && error.message ? error.message : t("sectionImport.invalidSource"));
    }
  }

  function confirmImport(): void {
    if (!confirmSection || !sourceBytes) return;
    playSfx("confirm");
    try {
      editor.importSection(sourceBytes, confirmSection.byteRanges);
      toast.success(t("sectionImport.imported", { label: localizeTransferableSectionLabel(t, confirmSection) }));
    } catch (error) {
      toast.error(t("sectionImport.importFailed", {
        defaultValue: "Could not import {{label}}: {{message}}",
        label: localizeTransferableSectionLabel(t, confirmSection),
        message: error instanceof Error ? error.message : String(error),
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
        <SubHeader>{t("sectionImport.selectSource")}</SubHeader>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: "8px 0 14px" }}>
          <GameButton size="sm" variant="primary" sfx={null} onClick={() => fileInputRef.current?.click()}>
            ⇪ {t("sectionImport.browse")}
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
          {sourceBytes && <Chip tone="green">✓ {sourceFilename}</Chip>}
          {sourceError && <span style={{ color: "var(--rb-red)", fontSize: 12.5 }}>{sourceError}</span>}
        </div>

        <SubHeader>{t("sectionImport.chooseSections")}</SubHeader>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          {transferableSections.map((section) => (
            <div
              key={section.id}
              style={{
                display: "flex",
                gap: 14,
                alignItems: "center",
                flexWrap: "wrap",
                padding: "8px 10px",
                background: "rgba(8, 15, 30, 0.5)",
                border: "1px solid var(--rb-border-soft)",
              }}
            >
              <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>{localizeTransferableSectionLabel(t, section)}</span>
                  <Chip tone={section.risk === "safe" ? "green" : "warn"}>{localizeRisk(t, section.risk)}</Chip>
                </div>
                <span className="rb-muted" style={{ fontSize: 12 }}>{localizeTransferableSectionDescription(t, section)}</span>
              </div>
              <GameButton
                size="sm"
                sfx="modal_open"
                disabled={!sourceBytes}
                description={localizeTransferableSectionDescription(t, section)}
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
            <GameButton variant="warn" sfx={null} onClick={confirmImport}>{t("common.import")}</GameButton>
          </>
        )}
      >
        {confirmSection && (
          <>
            <p style={{ margin: "0 0 4px", fontWeight: 700 }}>{localizeTransferableSectionLabel(t, confirmSection)}</p>
            <p className="rb-muted" style={{ margin: "0 0 10px", fontSize: 12.5 }}>{localizeTransferableSectionDescription(t, confirmSection)}</p>
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--rb-cyan)" }}>
              {t("sectionImport.confirmBody", { filename: sourceFilename })}
            </p>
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

function localizeSourceValidationMessage(t: TFn, message: string | undefined): string {
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') return t("validation.wrongFilename");
  if (message === "The save file is empty.") return t("validation.saveEmpty");
  return message || t("sectionImport.invalidSource");
}
