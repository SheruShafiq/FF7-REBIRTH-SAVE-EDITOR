import type { DesktopBridge } from "./desktopBridge";

declare global {
  interface Window {
    ff7Desktop?: DesktopBridge;
  }
}

export {};
