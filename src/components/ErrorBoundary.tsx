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
import { currentRouteTemplate, track } from "../analytics";
import "./dialogs.css";
import { AlertTriangle, Download, RotateCcw } from "./ui/icons";
import { EmptyState, GameButton, Panel } from "./ui/primitives";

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
  /** Runs on "Try again", to get rid of what caused the crash. */
  onReset?: () => void;
  /** Shows the message on top of the page (for crashes inside dialogs). */
  overlay?: boolean;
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
    // Analytics only learns THAT a page crashed and on which route template:
    // the message and stack stay local (they can contain file paths).
    track("app_error", { kind: "render", route: currentRouteTemplate() });
  }

  componentDidUpdate(previous: ErrorBoundaryProps): void {
    if (this.state.error && keysChanged(previous.resetKeys, this.props.resetKeys)) {
      this.reset();
    }
  }

  private reset = (): void => {
    this.setState({ downloadMessage: "", error: null });
  };

  private retry = (): void => {
    this.props.onReset?.();
    this.reset();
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
      <div className={`rb-crash${this.props.overlay ? " rb-crash--overlay" : ""}`} role="alert" {...(this.props.overlay ? { "data-nav-scope": "" } : {})}>
        <Panel tone="danger" className="rb-crash__card">
          <EmptyState
            icon={AlertTriangle}
            title={tr("errorBoundary.title", "Something went wrong")}
            action={(
              <div className="rb-stack rb-stack--sm">
                <div className="rb-crash__actions">
                  {canDownload && (
                    <GameButton variant="primary" icon={Download} sfx={null} onClick={() => void this.downloadSave()}>
                      {tr("errorBoundary.download", "Download current save")}
                    </GameButton>
                  )}
                  <GameButton icon={RotateCcw} sfx={null} onClick={this.retry}>
                    {tr("errorBoundary.retry", "Try again")}
                  </GameButton>
                </div>
                {downloadMessage && <p className="rb-note">{downloadMessage}</p>}
              </div>
            )}
          >
            <div className="rb-stack rb-stack--sm">
              <p className="rb-note">
                {tr(
                  "errorBoundary.body",
                  "This page hit an unexpected error. Your edits are still in memory. Download the current save before doing anything else, then try again.",
                )}
              </p>
              <pre className="rb-crash__error">{error.message}</pre>
            </div>
          </EmptyState>
        </Panel>
      </div>
    );
  }
}

function keysChanged(previous: ReadonlyArray<unknown> | undefined, next: ReadonlyArray<unknown> | undefined): boolean {
  if (!previous || !next) return previous !== next;
  return previous.length !== next.length || previous.some((value, index) => !Object.is(value, next[index]));
}
