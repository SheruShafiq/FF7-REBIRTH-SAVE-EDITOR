/**
 * Save diff — compare current edits against a snapshot (taken in-app or
 * loaded from disk). Deep-linkable via ?diff=1; snapshot persists in the
 * save context while the session lives.
 */
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import type { SectionDiff } from "../core/model";
import { useSave } from "../providers/SaveProvider";
import { localizeSectionLabel, localizeValue } from "../i18nUtils";
import { playSfx } from "../sfx";
import { Chip, DialogShell, GameButton, SubHeader } from "./ui";

interface SaveDiffDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SaveDiffDialog({ open, onClose }: SaveDiffDialogProps) {
  const { t } = useTranslation();
  const { editor, snapshotBytes, setSnapshotBytes } = useSave();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const diff = open && snapshotBytes ? editor.diffAgainstBuffer(snapshotBytes) : null;
  const totalChanges = diff?.reduce((a, s) => a + s.changes.length, 0) ?? 0;

  async function handleLoadSnapshotFile(file: File): Promise<void> {
    const buf = await file.arrayBuffer();
    playSfx("file_load");
    setSnapshotBytes(buf);
  }

  return (
    <DialogShell
      open={open}
      width={760}
      title={t("saveDiff.title")}
      onClose={onClose}
      actions={<GameButton sfx={null} onClick={onClose}>{t("common.close")}</GameButton>}
    >
      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".sav"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleLoadSnapshotFile(file);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
      />

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <GameButton size="sm" variant="primary" description={t("saveDiff.takeSnapshotDesc", "Remember the current state to compare against later")} onClick={() => { setSnapshotBytes(editor.snapshot()); }}>
          ◇ {t("saveDiff.takeSnapshot")}
        </GameButton>
        {!hasDesktopBridge() && (
          <GameButton size="sm" sfx={null} onClick={() => fileInputRef.current?.click()}>
            ⇪ {t("saveDiff.loadSnapshot")}
          </GameButton>
        )}
        {snapshotBytes && (
          <Chip tone="cyan">{t("saveDiff.snapshotSize", { size: (snapshotBytes.byteLength / 1024).toFixed(0) })}</Chip>
        )}
      </div>

      {!snapshotBytes && (
        <p className="rb-muted" style={{ textAlign: "center", padding: 28 }}>{t("saveDiff.noSnapshot")}</p>
      )}

      {snapshotBytes && diff && diff.length === 0 && (
        <p className="rb-muted" style={{ textAlign: "center", padding: 28 }}>{t("saveDiff.noChanges")}</p>
      )}

      {snapshotBytes && diff && diff.length > 0 && (
        <>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12 }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>
              {t("saveDiff.sectionCount", { count: diff.length, plural: diff.length === 1 ? "" : "s" })}
            </span>
            <Chip tone="warn">{t("saveDiff.totalChanges", { count: totalChanges })}</Chip>
          </div>
          {diff.map((section) => (
            <SectionDiffBlock key={section.sectionLabel} diff={section} />
          ))}
        </>
      )}
    </DialogShell>
  );
}

function SectionDiffBlock({ diff }: { diff: SectionDiff }) {
  const { t } = useTranslation();

  return (
    <div style={{ marginBottom: 16, borderLeft: "3px solid var(--rb-cyan)", paddingLeft: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
        <SubHeader>{localizeSectionLabel(t, diff.sectionId || "", diff.sectionLabel)}</SubHeader>
        <Chip>{t("saveDiff.changeCount", { count: diff.changes.length, plural: diff.changes.length === 1 ? "" : "s" })}</Chip>
      </div>
      <div style={{ display: "grid", gap: 3 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto auto", gap: 12, fontSize: 10.5, color: "var(--rb-text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", padding: "0 8px" }}>
          <span>{t("saveDiff.field")}</span>
          <span>{t("saveDiff.snapshot")}</span>
          <span>{t("saveDiff.current")}</span>
        </div>
        {diff.changes.map((change, i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) auto auto",
              gap: 12,
              alignItems: "baseline",
              fontSize: 12.5,
              padding: "4px 8px",
              background: i % 2 ? "transparent" : "rgba(8, 15, 30, 0.5)",
            }}
          >
            <span style={{ wordBreak: "break-word" }}>{change.label}</span>
            <span style={{ color: "var(--rb-red)", whiteSpace: "nowrap" }}>{localizeValue(t, change.oldValue)}</span>
            <span style={{ color: "var(--rb-green)", whiteSpace: "nowrap" }}>{localizeValue(t, change.newValue)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
