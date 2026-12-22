/** Save Diff: how much changed in parts of the save the editor has no names for. */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useSave } from "../providers/SaveProvider";
import { Icons } from "./ui";

const SHOWN_RANGES = 200;

export function UnnamedChangesNote({ snapshot }: { snapshot: ArrayBuffer }) {
  const { t } = useTranslation();
  const { editor, revision } = useSave();
  const { bytes, ranges } = useMemo(() => {
    void revision;
    return editor.getUnnamedChanges(snapshot);
  }, [editor, revision, snapshot]);

  if (!bytes) {
    return <p className="rb-note">{t("saveDiff.unnamedNone")}</p>;
  }

  return (
    <div className="rb-callout-box">
      <Icons.Info size={16} aria-hidden />
      <details>
        <summary>{t("saveDiff.unnamed", { count: bytes })}</summary>
        <p className="rb-note">{t("saveDiff.unnamedDesc")}</p>
        <p className="rb-note" style={{ overflowWrap: "anywhere" }}>
          {ranges.slice(0, SHOWN_RANGES)
            .map(({ end, start }) => (end - start === 1 ? `0x${start.toString(16)}` : `0x${start.toString(16)}–0x${(end - 1).toString(16)}`))
            .join(", ")}
          {ranges.length > SHOWN_RANGES ? ` ${t("equipmentRepair.more", { count: ranges.length - SHOWN_RANGES })}` : ""}
        </p>
      </details>
    </div>
  );
}
