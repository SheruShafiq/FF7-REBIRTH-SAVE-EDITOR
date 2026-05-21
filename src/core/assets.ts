const baseUrl = import.meta.env.BASE_URL || "/";

export function assetPath(path: string): string {
  const cleanPath = path.replace(/^\/+/, "");

  if (typeof document !== "undefined" && document.baseURI.startsWith("file:")) {
    return new URL(cleanPath, document.baseURI).href;
  }

  if (!baseUrl || baseUrl === "./") {
    return `./${cleanPath}`;
  }

  return `${baseUrl.replace(/\/?$/, "/")}${cleanPath}`;
}

export function assetCssUrl(path: string): string {
  return `url("${assetPath(path)}")`;
}
