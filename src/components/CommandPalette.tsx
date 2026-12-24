/**
 * Ctrl+K command palette — searches every page, action, and schema field.
 * Selecting a field opens its page with the cursor on that field; actions open their
 * dialogs via query params so results are shareable URLs.
 */
import type { TFunction } from "i18next";
import { Fragment, useCallback, useDeferredValue, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";

import { track, type CommandPaletteActionId } from "../analytics";
import { RouteGlyph } from "../app/routeIcons";
import { fieldsPath, MENU_ROUTES, type AppRouteDef } from "../app/routes";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type SchemaIndexEntry, buildSchemaIndex, hiddenInSchema } from "../domain/rebirth/schemaIndex";
import { BULK_PARAM, DIFF_PARAM, IMPORT_PARAM } from "../layouts/EditorLayout";
import { useHints } from "../input/hints";
import { localizeSectionLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx, useTypingSfx } from "../sfx";
import "./dialogs.css";
import { Badge, EmptyState, Icons, Kbd, useModalFocus, type BadgeTone } from "./ui";
import type { LucideIcon } from "./ui/icons";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface ActionCommand {
  /** Fixed ids only: this is what analytics reports when an action is run. */
  id: CommandPaletteActionId;
  label: string;
  description: string;
  keywords: string[];
  badge?: string;
  icon: LucideIcon;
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

  const index = useMemo(
    () => buildSchemaIndex(sections, (item) => (
      // The open save can hide more, such as the abilities of other characters.
      hiddenInSchema(item) || ("type" in item && "id" in item && Boolean(item.id) && hiddenInSchema(editor.prepareItem(item)))
    )),
    [editor, sections],
  );

  const actions = useMemo<ActionCommand[]>(() => [
    {
      id: "backup",
      icon: Icons.Archive,
      label: t("palette.createBackup", "Create Backup"),
      description: t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file"),
      keywords: ["backup", "copy", "safety"],
      run: () => void createBackup(),
    },
    {
      id: "bulk-items",
      icon: Icons.Package,
      label: t("palette.bulkItems", "Bulk Add Items"),
      description: t("home.bulkItemsDesc"),
      keywords: ["bulk add", "items", "materials", "inventory"],
      run: () => navigate(`/inventory?${BULK_PARAM}=items`),
    },
    {
      id: "bulk-materia",
      icon: Icons.Gem,
      label: t("palette.bulkMateria", "Bulk Add Materia"),
      description: t("home.bulkMateriaDesc", "Add many materia at once"),
      keywords: ["bulk add materia", "materia", "ap", "max materia"],
      run: () => navigate(`/materia?${BULK_PARAM}=materia`),
    },
    {
      id: "bulk-weapons",
      icon: Icons.Swords,
      label: t("palette.bulkWeapons", "Bulk Add Weapons"),
      description: t("bulk.openWeaponsDesc", "Fill empty slots with many weapons at once"),
      keywords: ["bulk add weapons", "weapons"],
      run: () => navigate(`/weapons?${BULK_PARAM}=weapons`),
    },
    {
      id: "bulk-transmuter",
      icon: Icons.FlaskConical,
      label: t("palette.bulkTransmuter", "Bulk Add Transmuter Chips"),
      description: t("tools.itemTransmuter.description", "Transmuter chips and crafting unlock inventory."),
      keywords: ["bulk add transmuter", "chips", "crafting"],
      run: () => navigate(`/transmuter?${BULK_PARAM}=transmuterChips`),
    },
    {
      id: "import",
      icon: Icons.Upload,
      label: t("palette.importSave", "Import from Another Save"),
      description: t("operations.importDesc", "Copy selected sections from a source save after reviewing the transfer."),
      keywords: ["import", "transfer", "copy"],
      badge: t("palette.guarded", "Guarded"),
      run: () => navigate(`/operations?${IMPORT_PARAM}=1`),
    },
    {
      id: "diff",
      icon: Icons.ArrowLeftRight,
      label: t("palette.saveDiff", "Save Diff / Snapshot"),
      description: t("operations.diffDesc", "Compare the current save against a snapshot before deciding what to keep."),
      keywords: ["diff", "compare", "snapshot"],
      run: () => navigate(`/operations?${DIFF_PARAM}=1`),
    },
  ], [createBackup, navigate, t]);

  const search = useCallback((text: string): CommandResult[] => {
    const q = text.trim().toLowerCase();

    if (q.length < 2) {
      return [
        ...MENU_ROUTES.slice(0, 6).map((route): CommandResult => ({ kind: "route", route })),
        ...actions.slice(0, 4).map((action): CommandResult => ({ kind: "action", action })),
      ];
    }

    const routeResults = MENU_ROUTES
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
  }, [actions, index, t]);
  const results = useMemo(() => (open ? search(deferredQuery) : []), [deferredQuery, open, search]);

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

  useModalFocus(dialogRef, { open, onClose: handleClose, initialFocus: (dialog) => dialog.querySelector("input") });

  if (!open) return null;

  function handleQueryChange(value: string): void {
    playTyping();
    setQuery(value);
  }

  function runResult(result: CommandResult): void {
    // Close first: the page that opens decides where the focus goes.
    onClose();
    playSfx("nav");
    if (result.kind === "route") {
      navigate(result.route.path);
    } else if (result.kind === "action") {
      track("command_palette_action", { action: result.action.id });
      result.action.run();
    } else {
      navigate(fieldsPath(result.entry.sectionId), { state: { field: result.entry.fieldKey } });
    }
  }

  const trimmedLength = deferredQuery.trim().length;
  let lastKind: CommandResult["kind"] | null = null;

  // Typing fields swallow arrows/Esc in the global input layer, so the palette handles
  // the three keys that make it feel like a palette: ↓ into the list, Enter runs the
  // top result, Esc closes in one press.
  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      const first = dialogRef.current?.querySelector<HTMLElement>(".rb-palette__row");
      if (first) { event.preventDefault(); first.focus(); }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat || event.nativeEvent.isComposing) return;
      // The list may still belong to an earlier word, so look up what is typed now.
      const [first] = search(query);
      if (first) runResult(first);
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleClose();
    }
  }

  return createPortal(
    <div className="rb-dialog-overlay rb-palette-overlay" onClick={(event) => { if (event.target === event.currentTarget) handleClose(); }}>
      <div
        className="rb-dialog rb-palette"
        role="dialog"
        aria-modal="true"
        data-nav-scope=""
        aria-label={t("palette.title", "Command Palette")}
        ref={dialogRef}
      >
        <div className="rb-palette__search">
          <Icons.Search size={20} strokeWidth={2.2} aria-hidden />
          <input
            data-nav=""
            aria-label={t("palette.searchLabel", "Search pages, actions, and fields")}
            placeholder={t("palette.placeholder", "Try Zack, bulk add materia, Gilgamesh, reset Queen's Blood, Gil…")}
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <Kbd>Ctrl K</Kbd>
        </div>

        <div className="rb-palette__list">
          {results.map((result, resultIndex) => {
            const showGroup = result.kind !== lastKind;
            lastKind = result.kind;
            const group = showGroup ? (
              <div className="rb-palette__group" key={`group-${result.kind}`}>
                {result.kind === "route"
                  ? t("palette.groupPages", "Pages")
                  : result.kind === "action"
                    ? t("palette.groupActions", "Actions")
                    : t("palette.groupFields", "Fields")}
              </div>
            ) : null;

            if (result.kind === "route") {
              const { route } = result;
              return (
                <Fragment key={`route-${route.path}`}>
                  {group}
                  <PaletteRow
                    icon={<RouteGlyph path={route.path} size={16} />}
                    title={t(route.labelKey, route.fallback)}
                    sub={t(route.descriptionKey, route.descriptionFallback)}
                    end={route.badge && <Badge tone={routeBadgeTone(route.badge)}>{t(`nav.badge.${route.badge}`)}</Badge>}
                    onRun={() => runResult(result)}
                  />
                </Fragment>
              );
            }

            if (result.kind === "action") {
              const { action } = result;
              const ActionIcon = action.icon;
              return (
                <Fragment key={`action-${action.id}`}>
                  {group}
                  <PaletteRow
                    icon={<ActionIcon size={16} aria-hidden />}
                    title={action.label}
                    sub={action.description}
                    end={action.badge && <Badge tone="warning">{action.badge}</Badge>}
                    onRun={() => runResult(result)}
                  />
                </Fragment>
              );
            }

            const value = fieldValues[resultIndex];
            return (
              <Fragment key={`field-${result.entry.sectionId}-${result.entry.path}-${resultIndex}`}>
                {group}
                <PaletteRow
                  icon={<Icons.Settings2 size={16} aria-hidden />}
                  title={result.entry.fieldLabel}
                  sub={`${localizeSectionLabel(t, result.entry.sectionId, result.entry.sectionLabel)} / ${result.entry.path}`}
                  end={value && value !== "-" ? <span className="rb-palette__value">{value}</span> : null}
                  onRun={() => runResult(result)}
                />
              </Fragment>
            );
          })}
          {trimmedLength >= 2 && results.length === 0 && (
            <EmptyState icon={Icons.Search} title={t("globalSearch.noMatches")}>
              {t("palette.emptyHint", "Try a page name, a field, or an action such as “bulk add”.")}
            </EmptyState>
          )}
        </div>

        <div className="rb-palette__foot">
          <span className="rb-palette__hint rb-palette__hint--nav"><Kbd>↑</Kbd><Kbd>↓</Kbd>{t("palette.hintNavigate", "navigate")}</span>
          <span className="rb-palette__hint"><Kbd>Enter</Kbd>{t("palette.hintOpen", "open")}</span>
          <span className="rb-palette__hint"><Kbd>Esc</Kbd>{t("palette.hintClose", "close")}</span>
          <span className="rb-palette__count" aria-live="polite">
            {trimmedLength < 2
              ? t("palette.suggested", "Suggested")
              : t("palette.resultCount", { defaultValue: "{{count}} results", count: results.length })}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function routeBadgeTone(badge: string): BadgeTone {
  if (badge === "verified") return "success";
  if (badge === "guarded") return "warning";
  if (badge === "experimental") return "labs";
  return "neutral";
}

interface PaletteRowProps {
  icon: ReactNode;
  title: string;
  sub: string;
  end?: ReactNode;
  onRun: () => void;
}

/** One result row; the Enter hint is revealed by CSS on the focused/hovered row. */
function PaletteRow({ icon, title, sub, end, onRun }: PaletteRowProps) {
  return (
    <button type="button" className="rb-palette__row" data-nav="" onClick={onRun}>
      <span className="rb-palette__icon">{icon}</span>
      <span className="rb-palette__text">
        <span className="rb-palette__title">{title}</span>
        <span className="rb-palette__sub">{sub}</span>
      </span>
      <span className="rb-palette__end">
        {end}
        <span className="rb-palette__enter"><Kbd>Enter</Kbd></span>
      </span>
    </button>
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
