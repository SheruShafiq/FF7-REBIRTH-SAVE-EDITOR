/**
 * Lets the user drop a save anywhere in the app. Loading goes through
 * loadFile, which asks before it replaces a save with unsaved edits.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import "./desktop.css";
import { Icons } from "./ui";

function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes("Files") === true;
}

export function DropLayer() {
  const { t } = useTranslation();
  const { loadFile } = useSave();
  const toast = useToast();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    function onDragOver(event: DragEvent): void {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    }
    // relatedTarget is only empty when the pointer leaves the window itself.
    function onDragLeave(event: DragEvent): void {
      if (event.relatedTarget === null) setDragging(false);
    }
    function onDrop(event: DragEvent): void {
      setDragging(false);
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const files = Array.from(event.dataTransfer!.files);
      const file = files.find((candidate) => /\.sav$/i.test(candidate.name)) ?? files[0];
      if (!file) return;
      if (files.length > 1) toast.info(t("file.dropOnlyOne", { filename: file.name }));
      void loadFile(file, "drop");
    }
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [loadFile, t, toast]);

  if (!dragging) return null;

  return (
    <div className="rb-drop-layer" data-testid="drop-layer">
      <div className="rb-drop-layer__card">
        <Icons.Upload size={30} strokeWidth={1.8} aria-hidden />
        <span className="rb-drop-layer__title">{t("file.dropToOpen")}</span>
        <span className="rb-note">{t("app.saveNameHint")}</span>
      </div>
    </div>
  );
}
