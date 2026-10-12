/**
 * Ctrl+K command palette — searches every page, action, and schema field.
 * Selecting a field deep-links to its section page; actions open their
 * dialogs via query params so results are shareable URLs.
 */
import type { TFunction } from "i18next";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";

import { APP_ROUTES, routeForSection, type AppRouteDef } from "../app/routes";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type SchemaIndexEntry, buildSchemaIndex } from "../domain/rebirth/schemaIndex";
import { BULK_PARAM, DIFF_PARAM, IMPORT_PARAM } from "../layouts/EditorLayout";
import { useHints } from "../input/hints";
import { localizeSectionLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx, useTypingSfx } from "../sfx";
import { Chip } from "./ui";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface ActionCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  badge?: string;
  run: () => void;
}

type CommandResult =
  | { kind: "route"; route: AppRouteDef }
  | { kind: "action"; action: ActionCommand }
  | { kind: "field"; entry: SchemaIndexEntry };

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { editor, sections, createBackup, revision } = useSave();
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const playTyping = useTypingSfx();
  const deferredQuery = useDeferredValue(query);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.run", "Run") },
    { action: "back", label: t("hints.close", "Close") },
  ]);

  const index = useMemo(() => buildSchemaIndex(sections), [sections]);

  const actions = useMemo<ActionCommand[]>(() => [
    {
      id: "backup",
      label: t("palette.createBackup", "Create Backup"),
      description: t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file"),
      keywords: ["backup", "copy", "safety"],
      run: () => void createBackup(),
    },
    {
      id: "bulk-items",
      label: t("palette.bulkItems", "Bulk Add Items"),
      description: t("home.bulkItemsDesc", "Add many items at once"),
      keywords: ["bulk add", "items", "materials", "inventory"],
      run: () => navigate(`/inventory?${BULK_PARAM}=items`),
    },
    {
      id: "bulk-materia",
      label: t("palette.bulkMateria", "Bulk Add Materia"),
      description: t("home.bulkMateriaDesc", "Add many materia at once"),
      keywords: ["bulk add materia", "materia", "ap", "max materia"],
      run: () => navigate(`/materia?${BULK_PARAM}=materia`),
    },
    {
      id: "bulk-weapons",
      label: t("palette.bulkWeapons", "Bulk Add Weapons"),
      description: t("bulk.openWeaponsDesc", "Fill empty slots with many weapons at once"),
      keywords: ["bulk add weapons", "weapons"],
      run: () => navigate(`/weapons?${BULK_PARAM}=weapons`),
    },
    {
      id: "bulk-transmuter",
      label: t("palette.bulkTransmuter", "Bulk Add Transmuter Chips"),
      description: t("tools.itemTransmuter.description", "Transmuter chips and crafting unlock inventory."),
      keywords: ["bulk add transmuter", "chips", "crafting"],
      run: () => navigate(`/transmuter?${BULK_PARAM}=transmuterChips`),
    },
    {
      id: "import",
      label: t("palette.importSave", "Import from Another Save"),
      description: t("operations.importDesc", "Copy selected sections from a source save after reviewing the transfer."),
      keywords: ["import", "transfer", "copy"],
      badge: t("palette.guarded", "Guarded"),
      run: () => navigate(`/operations?${IMPORT_PARAM}=1`),
    },
    {
      id: "diff",
      label: t("palette.saveDiff", "Save Diff / Snapshot"),
      description: t("operations.diffDesc", "Compare the current save against a snapshot before deciding what to keep."),
      keywords: ["diff", "compare", "snapshot"],
      run: () => navigate(`/operations?${DIFF_PARAM}=1`),
    },
  ], [createBackup, navigate, t]);

  const results = useMemo<CommandResult[]>(() => {
    if (!open) return [];
    const q = deferredQuery.trim().toLowerCase();

    if (q.length < 2) {
      return [
        ...APP_ROUTES.slice(0, 6).map((route): CommandResult => ({ kind: "route", route })),
        ...actions.slice(0, 4).map((action): CommandResult => ({ kind: "action", action })),
      ];
    }

    const routeResults = APP_ROUTES
      .filter((route) => [
        t(route.labelKey, route.fallback),
        route.fallback,
        t(route.descriptionKey, route.descriptionFallback),
        ...(route.keywords ?? []),
      ].some((value) => value.toLowerCase().includes(q)))
      .map((route): CommandResult => ({ kind: "route", route }));

    const actionResults = actions
      .filter((action) => [action.label, action.description, ...action.keywords].some((value) => value.toLowerCase().includes(q)))
      .map((action): CommandResult => ({ kind: "action", action }));

    const fieldResults = index
      .filter((entry) =>
        entry.fieldLabel.toLowerCase().includes(q)
        || entry.path.toLowerCase().includes(q)
        || entry.sectionLabel.toLowerCase().includes(q))
      .slice(0, 80)
      .map((entry): CommandResult => ({ kind: "field", entry }));

    return [...routeResults, ...actionResults, ...fieldResults].slice(0, 100);
  }, [actions, deferredQuery, index, open, t]);

  // Field values are read straight from the save buffer (up to 80 per query), so
  // compute them once per result set / save revision instead of on every render.
  const fieldValues = useMemo(
    () => results.map((result) => (result.kind === "field" ? readEntryValue(editor, result.entry, t) : "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` signals in-place edits to the editor buffer.
    [results, editor, revision, t],
  );

  const handleClose = useCallback((): void => {
    playSfx("sidebar_close");
    onClose();
  }, [onClose]);

  // Esc / pad-B: subscribe once per open (with cleanup) instead of from a ref callback.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const onBack = (event: Event) => { event.preventDefault(); event.stopPropagation(); handleClose(); };
    dialog.addEventListener("game-back", onBack);
    return () => dialog.removeEventListener("game-back", onBack);
  }, [open, handleClose]);

  if (!open) return null;

  function handleQueryChange(value: string): void {
    playTyping();
    setQuery(value);
  }

  function runResult(result: CommandResult): void {
    playSfx("nav");
    if (result.kind === "route") {
      navigate(result.route.path);
    } else if (result.kind === "action") {
      result.action.run();
    } else {
      const route = routeForSection(result.entry.sectionId);
      navigate(route?.path ?? "/home");
    }
    handleClose();
  }

  return createPortal(
    <div className="rb-dialog-overlay" style={{ alignItems: "flex-start", paddingTop: "8vh" }} onClick={(event) => { if (event.target === event.currentTarget) handleClose(); }}>
      <div
        className="rb-dialog"
        role="dialog"
        aria-modal="true"
        data-nav-scope=""
        style={{ "--rb-dialog-w": "640px", maxHeight: "76vh" } as React.CSSProperties}
        aria-label={t("palette.title", "Command Palette")}
        ref={dialogRef}
      >
        <div className="rb-dialog__head" style={{ gap: 10, justifyContent: "space-between", alignItems: "center" }}>
          <div className="rb-pill">{t("palette.title", "Command Palette")}</div>
          <Chip>Ctrl+K</Chip>
        </div>
        <div style={{ padding: "0 18px 10px" }}>
          <div className="rb-search">
            <span className="rb-search__icon">◇</span>
            <input
              autoFocus
              data-nav=""
              aria-label={t("palette.searchLabel", "Search pages, actions, and fields")}
              placeholder={t("palette.placeholder", "Try Zack, bulk add materia, Gilgamesh, reset Queen's Blood, Gil…")}
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
            />
          </div>
          <span className="rb-faint" style={{ fontSize: 11, display: "block", marginTop: 6 }}>
            {deferredQuery.trim().length < 2
              ? t("palette.suggested", "Suggested")
              : t("palette.resultCount", { defaultValue: "{{count}} results", count: results.length })}
          </span>
        </div>

        <div className="rb-dialog__body" style={{ paddingTop: 0 }}>
          <div className="rb-list">
            {results.map((result, resultIndex) => {
              if (result.kind === "route") {
                return (
                  <button key={`route-${result.route.path}`} type="button" className="rb-list-row" data-nav="" style={{ gridTemplateColumns: "30px minmax(0,1fr) auto" }} onClick={() => runResult(result)}>
                    {result.route.icon
                      ? <img className="rb-list-row__icon" src={result.route.icon} alt="" loading="lazy" />
                      : <span className="rb-list-row__icon--placeholder">◆</span>}
                    <span style={{ minWidth: 0 }}>
                      <span className="rb-list-row__name" style={{ display: "block" }}>{t(result.route.labelKey, result.route.fallback)}</span>
                      <span className="rb-faint" style={{ fontSize: 11, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t(result.route.descriptionKey, result.route.descriptionFallback)}
                      </span>
                    </span>
                    {result.route.badge && <Chip tone={result.route.badge === "verified" ? "green" : result.route.badge === "guarded" ? "warn" : undefined}>{result.route.badge}</Chip>}
                  </button>
                );
              }

              if (result.kind === "action") {
                return (
                  <button key={`action-${result.action.id}`} type="button" className="rb-list-row" data-nav="" style={{ gridTemplateColumns: "30px minmax(0,1fr) auto" }} onClick={() => runResult(result)}>
                    <span className="rb-list-row__icon--placeholder">▶</span>
                    <span style={{ minWidth: 0 }}>
                      <span className="rb-list-row__name" style={{ display: "block" }}>{result.action.label}</span>
                      <span className="rb-faint" style={{ fontSize: 11, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {result.action.description}
                      </span>
                    </span>
                    {result.action.badge && <Chip tone="warn">{result.action.badge}</Chip>}
                  </button>
                );
              }

              const value = fieldValues[resultIndex];
              return (
                <button key={`field-${result.entry.sectionId}-${result.entry.path}-${resultIndex}`} type="button" className="rb-list-row" data-nav="" style={{ gridTemplateColumns: "30px minmax(0,1fr) auto" }} onClick={() => runResult(result)}>
                  <span className="rb-list-row__icon--placeholder">◇</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="rb-list-row__name" style={{ display: "block" }}>{result.entry.fieldLabel}</span>
                    <span className="rb-faint" style={{ fontSize: 11, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {localizeSectionLabel(t, result.entry.sectionId, result.entry.sectionLabel)} / {result.entry.path}
                    </span>
                  </span>
                  <span className="rb-list-row__meta">{value}</span>
                </button>
              );
            })}
            {deferredQuery.trim().length >= 2 && results.length === 0 && (
              <p className="rb-muted" style={{ textAlign: "center", padding: 22 }}>{t("globalSearch.noMatches")}</p>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function readEntryValue(editor: RebirthSaveEditor, entry: SchemaIndexEntry, t: TFunction): string {
  try {
    if (entry.kind === "bitflag" && entry.bitflagsItem) {
      const flags = editor.readBitflags(entry.bitflagsItem);
      const match = flags.find((f) => f.offset === entry.flag?.offset && f.bit === entry.flag?.bit);
      return match ? (match.checked ? t("common.on") : t("common.off")) : "-";
    }
    if (entry.kind === "int" && entry.intItem) {
      return String(editor.readInt(entry.intItem));
    }
  } catch {
    return "-";
  }
  return "-";
}
