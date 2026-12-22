/**
 * Up to version 1.3 the desktop page had another address, and settings such as
 * the language are stored per address. The main process hands over the old ones
 * once. Imported first in main.tsx, before anything reads a setting.
 */
try {
  for (const [key, value] of Object.entries(window.ff7Desktop?.oldSettings ?? {})) {
    if (window.localStorage.getItem(key) === null) {
      window.localStorage.setItem(key, value);
    }
  }
} catch {
  // Without storage the app starts with its defaults.
}

export {};
