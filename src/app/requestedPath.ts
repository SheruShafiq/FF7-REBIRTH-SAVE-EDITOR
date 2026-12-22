/** The page a link asked for while no save was open; the editor goes there once one is loaded. */
let requested: string | undefined;

export function rememberRequestedPath(path: string): void {
  requested = path;
}

export function requestedPath(): string {
  return requested ?? "/home";
}

export function clearRequestedPath(): void {
  requested = undefined;
}
