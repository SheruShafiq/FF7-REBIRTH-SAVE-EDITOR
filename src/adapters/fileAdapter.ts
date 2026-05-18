import { saveAs } from "file-saver";

export async function openBrowserFile(file: File): Promise<File> {
  return file;
}

export function downloadSave(filename: string, buffer: ArrayBuffer): void {
  const blob = new Blob([buffer], {
    type: "application/octet-stream",
  });

  saveAs(blob, filename);
}
