/**
 * Save diff — compare current edits against a snapshot (taken in-app or
 * loaded from disk). Deep-linkable via ?diff=1; snapshot persists in the
 * save context while the session lives.
 */
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import type { SectionDiff } from "../core/model";
import { useSave } from "../providers/SaveProvider";
import { localizeSectionLabel, localizeValue } from "../i18nUtils";
import { playSfx } from "../sfx";
import { Chip, DialogShell, GameButton, SubHeader, VirtualList } from "./ui";

interface SaveDiffDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SaveDiffDialog({ open, onClose }: SaveDiffDialogProps) {
  const { t } = useTranslation();
  const { editor, snapshotBytes, setSnapshotBytes, revision } = useSave();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Diffing walks every section; only redo it when the dialog opens, the snapshot
  // changes, or the save was edited (revision), not on every re-render.
  const diff = useMemo(
    () => (open && snapshotBytes ? editor.diffAgainstBuffer(snapshotBytes) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is the save-edit signal; editor mutates in place.
    [open, snapshotBytes, editor, revision],
  );
  const totalChanges = diff?.reduce((a, s) => a + s.changes.length, 0) ?? 0;
  const rows = useMemo(() => (diff ? flattenDiff(diff) : []), [diff]);
  const virtualize = rows.length > VIRTUALIZE_THRESHOLD;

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
          {virtualize ? (
            <VirtualList
              items={rows}
              itemHeight={DIFF_ROW_HEIGHT}
              height="52vh"
              overscan={12}
              renderItem={(row) => <DiffRowView row={row} compact />}
            />
          ) : (
            rows.map((row, i) => <DiffRowView key={i} row={row} />)
          )}
        </>
      )}
    </DialogShell>
  );
}

const VIRTUALIZE_THRESHOLD = 150;
const DIFF_ROW_HEIGHT = 30;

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

const GRID = "minmax(0, 1fr) auto auto";

function DiffRowView({ row, compact }: { row: DiffRow; compact?: boolean }) {
  const { t } = useTranslation();
  const frame = { borderLeft: "3px solid var(--rb-cyan)", paddingLeft: 12 } as const;
  const rowHeight = compact ? { height: DIFF_ROW_HEIGHT, boxSizing: "border-box" as const, overflow: "hidden" } : null;

  if (row.kind === "section") {
    const { diff } = row;
    return (
      <div style={{ ...frame, display: "flex", gap: 8, alignItems: "center", marginTop: compact ? 0 : 16, marginBottom: 6, ...rowHeight }}>
        <SubHeader>{localizeSectionLabel(t, diff.sectionId || "", diff.sectionLabel)}</SubHeader>
        <Chip>{t("saveDiff.changeCount", { count: diff.changes.length, plural: diff.changes.length === 1 ? "" : "s" })}</Chip>
      </div>
    );
  }

  if (row.kind === "columns") {
    return (
      <div style={{ ...frame, display: "grid", gridTemplateColumns: GRID, gap: 12, fontSize: 10.5, color: "var(--rb-text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", padding: "0 8px 0 12px", alignItems: "center", ...rowHeight }}>
        <span>{t("saveDiff.field")}</span>
        <span>{t("saveDiff.snapshot")}</span>
        <span>{t("saveDiff.current")}</span>
      </div>
    );
  }

  const { change } = row;
  return (
    <div
      style={{
        ...frame,
        display: "grid",
        gridTemplateColumns: GRID,
        gap: 12,
        alignItems: "baseline",
        fontSize: 12.5,
        padding: "4px 8px 4px 12px",
        background: row.striped ? "rgba(8, 15, 30, 0.5)" : "transparent",
        ...rowHeight,
      }}
    >
      <span style={compact ? { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : { wordBreak: "break-word" }} title={compact ? change.label : undefined}>{change.label}</span>
      <span style={{ color: "var(--rb-red)", whiteSpace: "nowrap" }}>{localizeValue(t, change.oldValue)}</span>
      <span style={{ color: "var(--rb-green)", whiteSpace: "nowrap" }}>{localizeValue(t, change.newValue)}</span>
    </div>
  );
}
