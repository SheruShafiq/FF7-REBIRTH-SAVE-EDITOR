/**
 * Render-crash safety net. The recovery screen deliberately uses only plain
 * elements, global CSS classes and the i18next singleton (no providers, no
 * editor hooks), so it still works when the crashed subtree took a context
 * with it. Its "Download current save" button exports the in-memory edited
 * save so a crash never costs the user their edits.
 */
import i18next from "i18next";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { saveEditedFile } from "../adapters/fileAdapter";

export interface RecoverableSave {
  bytes: ArrayBuffer;
  filename: string;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Returns the current edited save for download; must not throw. */
  getRecoverySave?: () => RecoverableSave | null;
  /** The boundary resets itself when any of these values change (e.g. the route). */
  resetKeys?: ReadonlyArray<unknown>;
}

interface ErrorBoundaryState {
  downloadMessage: string;
  error: Error | null;
}

const tr = (key: string, defaultValue: string): string => {
  try {
    return i18next.isInitialized ? i18next.t(key, { defaultValue }) : defaultValue;
  } catch {
    return defaultValue;
  }
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { downloadMessage: "", error: null };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled UI error", error, info.componentStack);
  }

  componentDidUpdate(previous: ErrorBoundaryProps): void {
    if (this.state.error && keysChanged(previous.resetKeys, this.props.resetKeys)) {
      this.reset();
    }
  }

  private reset = (): void => {
    this.setState({ downloadMessage: "", error: null });
  };

  private readRecoverySave(): RecoverableSave | null {
    try {
      return this.props.getRecoverySave?.() ?? null;
    } catch {
      return null;
    }
  }

  private downloadSave = async (): Promise<void> => {
    const recovery = this.readRecoverySave();
    if (!recovery) {
      this.setState({ downloadMessage: tr("errorBoundary.noSave", "There is no save in memory to download.") });
      return;
    }
    try {
      const result = await saveEditedFile(recovery.filename, recovery.bytes, true);
      this.setState({
        downloadMessage: result.error
          ? result.error
          : result.saved
            ? tr("errorBoundary.downloaded", "Save downloaded.")
            : "",
      });
    } catch (error) {
      this.setState({ downloadMessage: error instanceof Error ? error.message : tr("errorBoundary.downloadFailed", "The save could not be downloaded.") });
    }
  };

  render(): ReactNode {
    const { error, downloadMessage } = this.state;
    if (!error) return this.props.children;

    const canDownload = Boolean(this.props.getRecoverySave);

    return (
      <div className="rb-page" role="alert" style={{ display: "grid", gap: 12, justifyItems: "start", padding: 24 }}>
        <h2 style={{ margin: 0 }}>{tr("errorBoundary.title", "Something went wrong")}</h2>
        <p className="rb-muted" style={{ margin: 0, maxWidth: 560 }}>
          {tr(
            "errorBoundary.body",
            "This page hit an unexpected error. Your edits are still in memory. Download the current save before doing anything else, then try again.",
          )}
        </p>
        <pre
          className="rb-faint"
          style={{ margin: 0, maxWidth: "100%", overflow: "auto", fontSize: 12, whiteSpace: "pre-wrap" }}
        >
          {error.message}
        </pre>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {canDownload && (
            <button type="button" className="rb-btn rb-btn--primary" onClick={() => void this.downloadSave()}>
              {tr("errorBoundary.download", "Download current save")}
            </button>
          )}
          <button type="button" className="rb-btn" onClick={this.reset}>
            {tr("errorBoundary.retry", "Try again")}
          </button>
        </div>
        {downloadMessage && <p style={{ margin: 0, fontSize: 12.5 }}>{downloadMessage}</p>}
      </div>
    );
  }
}

function keysChanged(previous: ReadonlyArray<unknown> | undefined, next: ReadonlyArray<unknown> | undefined): boolean {
  if (!previous || !next) return previous !== next;
  return previous.length !== next.length || previous.some((value, index) => !Object.is(value, next[index]));
}
