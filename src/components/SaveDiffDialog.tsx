/**
 * Save diff — compare current edits against a snapshot (taken in-app or
 * loaded from disk). Deep-linkable via ?diff=1; snapshot persists in the
 * save context while the session lives.
 */
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import type { SectionDiff } from "../core/model";
import { validateRebirthSave } from "../domain/rebirth/RebirthSaveEditor";
import { localizeDomainError } from "../domainErrors";
import { localizeValidationMessage, useSave } from "../providers/SaveProvider";
import { localizeSectionLabel, localizeValue } from "../i18nUtils";
import { playSfx } from "../sfx";
import "./dialogs.css";
import { Badge, DialogShell, EmptyState, GameButton, Icons, SectionTitle, Stat, VirtualList, type BadgeTone } from "./ui";
import { UnnamedChangesNote } from "./UnnamedChangesNote";

interface SaveDiffDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SaveDiffDialog({ open, onClose }: SaveDiffDialogProps) {
  const { t } = useTranslation();
  const { editor, snapshotBytes, setSnapshotBytes, revision } = useSave();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState("");

  // Diffing walks every section; only redo it when the dialog opens, the snapshot
  // changes, or the save was edited (revision), not on every re-render.
  const { diff, diffError } = useMemo(() => {
    void revision; // the editor changes the save in place; this number says that it did
    if (!open || !snapshotBytes) return { diff: null, diffError: "" };
    try {
      return { diff: editor.diffAgainstBuffer(snapshotBytes), diffError: "" };
    } catch (error) {
      return { diff: null, diffError: localizeDomainError(error, t) };
    }
  }, [open, snapshotBytes, editor, revision, t]);
  const error = fileError || diffError;
  const totalChanges = diff?.reduce((a, s) => a + s.changes.length, 0) ?? 0;
  const rows = useMemo(() => (diff ? flattenDiff(diff) : []), [diff]);
  const virtualize = rows.length > VIRTUALIZE_THRESHOLD;

  async function handleLoadSnapshotFile(file: File): Promise<void> {
    setFileError("");
    try {
      const bytes = await file.arrayBuffer();
      // Any name is fine for a file that is only compared with, so only the contents are checked.
      const validation = validateRebirthSave("ff7rebirth001.sav", bytes);
      if (!validation.isValid) {
        setFileError(localizeValidationMessage(validation, t));
        return;
      }
      playSfx("file_load");
      setSnapshotBytes(bytes);
    } catch {
      setFileError(t("validation.selectedSaveReadFailed"));
    }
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

      <div className="rb-diff__tools">
        <GameButton
          size="sm"
          variant={snapshotBytes ? "default" : "primary"}
          icon={Icons.Archive}
          description={t("saveDiff.takeSnapshotDesc", "Remember the current state to compare against later")}
          onClick={() => { setFileError(""); setSnapshotBytes(editor.snapshot()); }}
        >
          {t("saveDiff.takeSnapshot")}
        </GameButton>
        {!hasDesktopBridge() && (
          <GameButton size="sm" icon={Icons.Upload} sfx={null} onClick={() => fileInputRef.current?.click()}>
            {t("saveDiff.loadSnapshot")}
          </GameButton>
        )}
      </div>

      {error && (
        <div className="rb-callout-box rb-callout-box--danger" role="alert">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {!snapshotBytes && (
        <EmptyState icon={Icons.History} title={t("saveDiff.noSnapshot")} />
      )}

      {snapshotBytes && diff && (
        <div className="rb-grid rb-grid--stats">
          <Stat label={t("saveDiff.sectionsLabel", "Sections changed")} value={diff.length} tone="gold" />
          <Stat label={t("saveDiff.changesLabel", "Fields changed")} value={totalChanges} tone={totalChanges > 0 ? "warning" : "success"} />
          <Stat label={t("saveDiff.snapshotLabel", "Snapshot")} value={`${(snapshotBytes.byteLength / 1024).toFixed(0)} KB`} />
        </div>
      )}

      {snapshotBytes && diff && diff.length === 0 && (
        <EmptyState icon={Icons.CircleCheck} title={t("saveDiff.noChanges")} />
      )}

      {snapshotBytes && diff && diff.length > 0 && (
        virtualize ? (
          <VirtualList
            className="rb-diff__list"
            items={rows}
            itemHeight={DIFF_ROW_HEIGHT}
            height="46vh"
            overscan={12}
            label={t("saveDiff.changesLabel")}
            renderItem={(row) => <DiffRowView row={row} compact />}
          />
        ) : (
          <div className="rb-diff__list" role="region" aria-label={t("saveDiff.changesLabel")}>
            {rows.map((row, i) => <DiffRowView key={i} row={row} />)}
          </div>
        )
      )}

      {snapshotBytes && diff && <UnnamedChangesNote snapshot={snapshotBytes} />}
    </DialogShell>
  );
}

const VIRTUALIZE_THRESHOLD = 150;
const DIFF_ROW_HEIGHT = 34;

type DiffRow =
  | { kind: "section"; diff: SectionDiff }
  | { kind: "columns" }
  | { kind: "change"; change: SectionDiff["changes"][number]; striped: boolean };

function flattenDiff(diff: SectionDiff[]): DiffRow[] {
  const rows: DiffRow[] = [];
  for (const section of diff) {
    rows.push({ kind: "section", diff: section });
    rows.push({ kind: "columns" });
    section.changes.forEach((change, i) => rows.push({ kind: "change", change, striped: i % 2 === 0 }));
  }
  return rows;
}

/** Unset u32 slot marker used by inventory-style tables. */
const EMPTY_SLOT = 0xffffffff;

function changeKind(oldValue: boolean | number, newValue: boolean | number): { key: string; fallback: string; tone: BadgeTone } {
  if (typeof newValue === "boolean") {
    return newValue
      ? { key: "saveDiff.typeSet", fallback: "Set", tone: "success" }
      : { key: "saveDiff.typeCleared", fallback: "Cleared", tone: "warning" };
  }
  if (oldValue === EMPTY_SLOT) return { key: "saveDiff.typeAdded", fallback: "Added", tone: "success" };
  if (newValue === EMPTY_SLOT) return { key: "saveDiff.typeRemoved", fallback: "Removed", tone: "danger" };
  return newValue >= Number(oldValue)
    ? { key: "saveDiff.typeIncreased", fallback: "Increased", tone: "success" }
    : { key: "saveDiff.typeDecreased", fallback: "Decreased", tone: "warning" };
}

function DiffRowView({ row, compact }: { row: DiffRow; compact?: boolean }) {
  const { t } = useTranslation();
  const rowClass = `rb-diff__row${compact ? " rb-diff__row--compact" : ""}`;

  if (row.kind === "section") {
    const { diff } = row;
    return (
      <div className={`rb-diff__section${compact ? " rb-diff__section--compact" : ""}`}>
        <SectionTitle>{localizeSectionLabel(t, diff.sectionId || "", diff.sectionLabel)}</SectionTitle>
        <Badge>{t("saveDiff.changeCount", { count: diff.changes.length, plural: diff.changes.length === 1 ? "" : "s" })}</Badge>
      </div>
    );
  }

  if (row.kind === "columns") {
    return (
      <div className={`${rowClass} rb-diff__row--head`}>
        <span>{t("saveDiff.field")}</span>
        <span className="rb-diff__before">{t("saveDiff.snapshot")}</span>
        <span />
        <span className="rb-diff__after">{t("saveDiff.current")}</span>
        <span />
      </div>
    );
  }

  const { change } = row;
  const kind = changeKind(change.oldValue, change.newValue);
  return (
    <div className={`${rowClass}${row.striped ? " rb-diff__row--striped" : ""}`}>
      <span className="rb-diff__field" title={compact ? change.label : undefined}>{change.label}</span>
      <span className="rb-diff__before">{localizeValue(t, change.oldValue)}</span>
      <Icons.ChevronRight className="rb-diff__arrow" size={14} aria-hidden />
      <span className="rb-diff__after">{localizeValue(t, change.newValue)}</span>
      <span className="rb-diff__type"><Badge tone={kind.tone}>{t(kind.key, kind.fallback)}</Badge></span>
    </div>
  );
}
