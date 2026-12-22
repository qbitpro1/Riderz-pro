/** The browser preview keeps the same data in localStorage. */
export function readSaved(name: string): string | null {
  try {
    return window.localStorage.getItem(`riderzpro.${name}`);
  } catch {
    return null;
  }
}

export function save(name: string, text: string): void {
  try {
    window.localStorage.setItem(`riderzpro.${name}`, text);
  } catch {
    // Private windows may refuse; the data is still in memory.
  }
}
