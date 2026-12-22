import { File, Paths } from "expo-file-system";

/**
 * Small pieces of data kept on the phone between visits: the cart, my car, saved products, the last home
 * screen. Each is one JSON file, read at once when the app opens. Nothing secret goes here; the sign-in
 * token will live in the phone's protected storage.
 */
const at = (name: string) => new File(Paths.document, `${name}.json`);

export function readSaved(name: string): string | null {
  try {
    const file = at(name);
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
}

export function save(name: string, text: string): void {
  try {
    const file = at(name);
    if (!file.exists) file.create();
    file.writeSync(text);
  } catch {
    // A full disk must not stop anyone from shopping; the data is still in memory.
  }
}
